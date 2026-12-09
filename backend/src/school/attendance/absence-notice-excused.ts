// «Sababli» kunlarni davomatga yozish (TZ U35). Tasdiqlanganda — bugungacha qamralgan o'quv kunlari darhol; keyingi
// kunlar — shu kun kelganda cron (har 5 daqiqa, arzon: faqat bugun yozuvi yo'qlar). Yozuv `EXCUSED`, manba `SYSTEM`:
// «kelmadi» cron'i SYSTEM yozuvini «sinf davomat olyapti» deb hisoblamaydi (boshqa bolalarga noto'g'ri «kelmadi» ketmaydi).
// Mavjud yozuv: qaror qilgan xodim bo'lsa ABSENT → EXCUSED (tuzatish tarixi bilan); keldi / kechikdi / erta ketdi —
// tegilmaydi. Keyin karta tegilsa EXCUSED saqlanadi va ziddiyat ochiladi (P21a qoidasi, `attendance-arrival.service`).

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma, SchoolAbsenceNotice } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { TASHKENT_TZ, tashkentDay } from '../../common/time/tashkent';
import { schoolDaysIn } from './absence-notice-dates';

type NoticeRef = Pick<SchoolAbsenceNotice, 'schoolId' | 'studentId' | 'fromDate' | 'toDate'>;

/** Tuzatish tarixidagi sabab (ota-ona izohi bu yerga yozilmaydi). */
export const EXCUSED_CORRECTION_REASON = '«Sababli» ariza tasdiqlandi';
/** Bir cron aylanishida ko'rib chiqiladigan arizalar. */
const SWEEP_BATCH = 500;

/** Qamralgan o'quv kunlarini (`upTo` gacha) EXCUSED qiladi. Yaratilgan + tuzatilgan yozuvlar soni. */
export async function applyExcused(
  tx: Prisma.TransactionClient,
  notice: NoticeRef,
  upTo: string,
  byStaffId: string | null,
  now: Date,
): Promise<number> {
  const student = await tx.schoolStudent.findUnique({
    where: { id: notice.studentId },
    select: { classId: true, archived: true, class: { select: { shift: { select: { weekdays: true } } } } },
  });
  if (!student || student.archived) return 0;
  const holidays = await tx.schoolHoliday.findMany({ where: { schoolId: notice.schoolId }, select: { date: true } });
  const days = schoolDaysIn(notice.fromDate, notice.toDate, upTo, student.class?.shift, new Set(holidays.map((h) => h.date)));
  if (days.length === 0) return 0;
  const records = await tx.schoolAttendance.findMany({
    where: { studentId: notice.studentId, date: { in: days } },
    select: { id: true, date: true, status: true },
  });
  const recorded = new Set(records.map((r) => r.date));
  const missing = days.filter((day) => !recorded.has(day));
  const created = missing.length
    ? (
        await tx.schoolAttendance.createMany({
          data: missing.map((date) => ({
            schoolId: notice.schoolId,
            date,
            studentId: notice.studentId,
            classId: student.classId,
            status: 'EXCUSED' as const,
            source: 'SYSTEM' as const,
          })),
          skipDuplicates: true,
        })
      ).count
    : 0;
  if (!byStaffId) return created;
  let corrected = 0;
  for (const record of records.filter((r) => r.status === 'ABSENT')) {
    // Parallel kirish (karta) bilan poyga: faqat hali ABSENT bo'lsa.
    const { count } = await tx.schoolAttendance.updateMany({ where: { id: record.id, status: 'ABSENT' }, data: { status: 'EXCUSED' } });
    if (count === 0) continue;
    await tx.schoolAttendanceCorrection.create({
      data: { attendanceId: record.id, at: now, byStaffId, from: 'ABSENT', to: 'EXCUSED', reason: EXCUSED_CORRECTION_REASON },
    });
    corrected += 1;
  }
  return created + corrected;
}

@Injectable()
export class AbsenceNoticeExcusedCron {
  private readonly logger = new Logger(AbsenceNoticeExcusedCron.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron('0 */5 * * * *', { name: 'school-absence-excused', timeZone: TASHKENT_TZ })
  async handleCron(): Promise<void> {
    try {
      const written = await this.sweep(new Date());
      if (written > 0) this.logger.log(`sababli kunlar davomatga yozildi: ${written}`);
    } catch (err) {
      this.logger.error(`sababli kunlar cron xatosi: ${String(err)}`);
    }
  }

  /** Bugunni qamragan tasdiqlangan, bugun yozuvi hali yo'q arizalar. Idempotent. */
  async sweep(now: Date = new Date()): Promise<number> {
    const today = tashkentDay(now);
    const due = await this.prisma.schoolAbsenceNotice.findMany({
      where: {
        status: 'CONFIRMED',
        fromDate: { lte: today },
        toDate: { gte: today },
        school: { status: 'ACTIVE' },
        student: { archived: false, attendance: { none: { date: today } } },
      },
      select: { id: true, schoolId: true, studentId: true, fromDate: true, toDate: true },
      take: SWEEP_BATCH,
    });
    let written = 0;
    for (const notice of due) {
      try {
        written += await this.prisma.$transaction((tx) => applyExcused(tx, notice, today, null, now));
      } catch (err) {
        this.logger.warn(`sababli kunni yozish (${notice.id}): ${String(err)}`);
      }
    }
    return written;
  }
}
