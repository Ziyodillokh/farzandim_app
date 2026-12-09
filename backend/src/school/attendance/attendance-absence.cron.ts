// "Kelmadi" cron'i (har 5 daqiqada, Toshkent). Panel simulyatori qoidasi:
// o'quv kunida (smena hafta kuni, bayram emas) smena boshi + lateAfterMinutes
// + 30 daqiqa o'tgach, bugun HECH QANDAY yozuvi yo'q o'quvchiga ABSENT (SYSTEM)
// yoziladi va ota-onaga bir marta "kelmadi" push. Qo'lda / kiosk / QR yozuvlari
// ustidan yozilmaydi; keyin kelsa — kirish uni PRESENT/LATE ga tuzatadi.
// Mock'dan farq: bugun davomati umuman olinmagan sinf (hech kim belgilanmagan
// yoki skanerlanmagan) o'tkazib yuboriladi — maktab bu sinfda tizimdan
// foydalanmayotgan bo'lsa ota-onalarga noto'g'ri "kelmadi" ketmasin.
// «Kelmadi» rejimi (TZ U40, Q02): AUTO va SHADOW — yuqoridagidek; ROLLCALL —
// 1-dars yo'qlamasi tasdiqlanmagan sinf oyna yopilguncha kutadi, ya'ni «kelmadi»
// max(oyna oxiri, cron vaqti) da ketadi (hozirgidan kech emas). Tasdiqlangan
// yo'qlamadan keyin har o'quvchida yozuv bor — cron ularga tegmaydi.

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../common/database/prisma.service';
import { isoWeekday, TASHKENT_TZ, tashkentDay } from '../../common/time/tashkent';
import { coveringWhere } from './absence-notice-dates';
import { AttendanceNotifyService } from './attendance-notify.service';
import { hhmmToMinutes, tashkentHhmm, tashkentMinute } from './attendance-time';
import { firstLessonsOf } from './roll-call.lessons';
import { windowState } from './roll-call.rules';

/** Kechikish chegarasidan keyin "kelmadi" deb hisoblash uchun qo'shimcha daqiqalar (panel: 30). */
export const ABSENCE_GRACE_MINUTES = 30;

export interface AbsenceSweepResult {
  marked: number;
  notified: number;
}

@Injectable()
export class AttendanceAbsenceCron {
  private readonly logger = new Logger(AttendanceAbsenceCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: AttendanceNotifyService,
  ) {}

  @Cron('0 */5 * * * *', { name: 'school-attendance-absence', timeZone: TASHKENT_TZ })
  async handleCron(): Promise<void> {
    try {
      const now = new Date();
      const result = await this.sweep(now);
      if (result.marked > 0) this.logger.log(`kelmadi: ${result.marked} yozuv, ${result.notified} push`);
      const retried = await this.notify.retryUndelivered(now);
      if (retried > 0) this.logger.log(`davomat xabarlari qayta yetkazildi: ${retried}`);
    } catch (err) {
      this.logger.error(`kelmadi cron xatosi: ${String(err)}`);
    }
  }

  /** Idempotent: qayta ishga tushirish yangi yozuv ham, ikkinchi push ham bermaydi. */
  async sweep(now: Date = new Date()): Promise<AbsenceSweepResult> {
    const today = tashkentDay(now);
    const minute = tashkentMinute(now);
    const weekday = isoWeekday(today);
    const schools = await this.prisma.school.findMany({
      where: { status: 'ACTIVE', holidays: { none: { date: today } } },
      select: {
        id: true,
        lateAfterMinutes: true,
        absenceMode: true,
        rollCallWindowMinutes: true,
        shifts: { select: { id: true, start: true, weekdays: true } },
      },
    });
    const total: AbsenceSweepResult = { marked: 0, notified: 0 };
    for (const school of schools) {
      const due = school.shifts.filter(
        (s) =>
          s.weekdays.includes(weekday) &&
          minute >= hhmmToMinutes(s.start) + school.lateAfterMinutes + ABSENCE_GRACE_MINUTES,
      );
      if (due.length === 0) continue;
      const shiftIds = due.map((s) => s.id);
      const waiting = school.absenceMode === 'ROLLCALL' ? await this.rollCallWaiting(school.id, shiftIds, today, minute, school.rollCallWindowMinutes) : [];
      const result = await this.markSchool(school.id, shiftIds, today, tashkentHhmm(now), waiting);
      total.marked += result.marked;
      total.notified += result.notified;
    }
    return total;
  }

  /**
   * ROLLCALL (U40): yo'qlamasi tasdiqlanmagan va oynasi hali yopilmagan sinflar — ularga hozircha «kelmadi» yo'q.
   * Darssiz sinf (1-darsi yo'q) kutmaydi — unda yo'qlama ham yo'q.
   */
  private async rollCallWaiting(schoolId: string, shiftIds: string[], today: string, minute: number, windowMinutes: number): Promise<string[]> {
    const classes = await this.prisma.schoolClass.findMany({ where: { schoolId, shiftId: { in: shiftIds } }, select: { id: true } });
    const lessons = await firstLessonsOf(this.prisma, schoolId, classes.map((c) => c.id), today);
    const open = lessons.filter((l) => windowState(hhmmToMinutes(l.lessonStart), windowMinutes, minute) !== 'CLOSED');
    if (open.length === 0) return [];
    const taken = await this.prisma.schoolRollCall.findMany({ where: { classId: { in: open.map((l) => l.classId) }, date: today }, select: { classId: true } });
    const done = new Set(taken.map((r) => r.classId));
    return open.filter((l) => !done.has(l.classId)).map((l) => l.classId);
  }

  private async markSchool(schoolId: string, shiftIds: string[], today: string, time: string, waiting: readonly string[] = []): Promise<AbsenceSweepResult> {
    const candidates = await this.prisma.schoolStudent.findMany({
      where: {
        schoolId,
        archived: false,
        enrolledAt: { lte: today },
        class: { shiftId: { in: shiftIds }, ...(waiting.length > 0 && { id: { notIn: [...waiting] } }) },
        attendance: { none: { date: today } },
        // «Sababli» ariza (kutilayotgan yoki tasdiqlangan) bugunni qamrasa — «kelmadi» yozilmaydi va ketmaydi (TZ U35).
        absenceNotices: { none: coveringWhere(today) },
      },
      select: { id: true, classId: true },
    });
    const taking = await this.prisma.schoolAttendance.findMany({
      where: { schoolId, date: today, source: { not: 'SYSTEM' }, classId: { not: null } },
      distinct: ['classId'],
      select: { classId: true },
    });
    const takingClasses = new Set(taking.map((r) => r.classId));
    const missing = candidates.filter((s) => s.classId && takingClasses.has(s.classId));
    if (missing.length === 0) return { marked: 0, notified: 0 };
    const created = await this.prisma.schoolAttendance.createMany({
      data: missing.map((s) => ({
        schoolId,
        date: today,
        studentId: s.id,
        classId: s.classId,
        status: 'ABSENT' as const,
        source: 'SYSTEM' as const,
      })),
      skipDuplicates: true,
    });
    // Parallel kirish (QR / kiosk) bo'lgan o'quvchi chetlanadi — faqat cron yozgan ABSENT.
    const absent = await this.prisma.schoolAttendance.findMany({
      where: { schoolId, date: today, studentId: { in: missing.map((s) => s.id) }, status: 'ABSENT', source: 'SYSTEM' },
      select: { id: true, studentId: true },
    });
    let notified = 0;
    for (const row of absent) {
      const sent = await this.notify.notifyAttendance({
        schoolId,
        studentId: row.studentId,
        date: today,
        kind: 'ABSENT',
        push: 'absent',
        time,
      });
      if (sent === 0) continue;
      notified += sent;
      await this.prisma.schoolAttendance.update({ where: { id: row.id }, data: { parentNotified: true } });
    }
    return { marked: created.count, notified };
  }
}
