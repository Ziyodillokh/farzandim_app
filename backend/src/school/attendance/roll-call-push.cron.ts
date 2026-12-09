// 1-dars yo'qlamasi pushlari (TZ U37, P29c) — har daqiqada (Toshkent). SHADOW / ROLLCALL rejimidagi maktabda har sinfning
// bugungi 1-darsi uchun oluvchiga (o'rinbosar → darsning o'qituvchisi → sinf rahbari, `roll-call.lessons.ts`): dars boshida
// «boshlanish», +10 da «eslatma» — `ROLLCALL`, NOW (`roll-call-push.rules.ts`). Takror tick yangi push bermaydi: kalit
// navbatda bor bo'lsa (yuborilgan bo'lsa ham) qayta qo'yilmaydi. Yo'qlama tasdiqlansa, oyna yopilsa, oluvchi almashsa
// (o'rinbosar tayinlandi) yoki maktab AUTO ga qaytsa — hali yuborilmagani navbatdan olinadi. Yetkazish vaqtini dispetcher
// hal qiladi (NOW — darsda ham darhol; sokin vaqtda ushlanadi, oyna yopilgach o'chadi). Arzon oldindan tekshiruv: maktabda
// bugun hech bir dars davri boshlanganiga oyna vaqtidan kam bo'lmasa (tun, dam olish, bayram, darslar orasi) va kutayotgan
// push bo'lmasa — maktab o'tkazib yuboriladi.

import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../common/database/prisma.service';
import { isoWeekday, TASHKENT_TZ, tashkentDay } from '../../common/time/tashkent';
import { StaffPushQueueService } from '../staff-notify/staff-push-queue.service';
import { lessonPeriods, parsePeriods } from '../timetable/timetable-rules';
import { hhmmToMinutes, tashkentMinute } from './attendance-time';
import { firstLessonsOf } from './roll-call.lessons';
import { dueRollCallPush, rollCallPushKey, RollCallPushStep } from './roll-call-push.rules';

const KIND = 'ROLLCALL' as const;

export interface RollCallPushSummary {
  enqueued: number;
  cancelled: number;
}

interface DuePush {
  classId: string;
  staffId: string;
  dedupeKey: string;
  step: RollCallPushStep;
}

interface SchoolDay {
  rollCallWindowMinutes: number;
  shifts: Array<{ weekdays: number[]; periods: unknown }>;
  holidays: unknown[];
}

/** Bugun biror smenaning biror dars davri oyna ichida boshlangan (1-dars shulardan biri) — yo'qlama ochiq bo'lishi mumkin. */
function windowMayBeOpen(school: SchoolDay, day: string, minute: number): boolean {
  if (school.holidays.length > 0) return false;
  const weekday = isoWeekday(day);
  return school.shifts.some(
    (shift) =>
      shift.weekdays.includes(weekday) &&
      lessonPeriods(parsePeriods(shift.periods)).some((p) => {
        const start = hhmmToMinutes(p.start);
        return minute >= start && minute < start + school.rollCallWindowMinutes;
      }),
  );
}

@Injectable()
export class RollCallPushCron {
  private readonly logger = new Logger(RollCallPushCron.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: StaffPushQueueService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE, { name: 'school-roll-call-push', timeZone: TASHKENT_TZ })
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const result = await this.sweep(new Date());
      if (result.enqueued > 0) this.logger.log(`yo'qlama pushlari: ${result.enqueued} navbatga, ${result.cancelled} olindi`);
    } catch (err) {
      this.logger.error(`yo'qlama pushlari cron xatosi: ${String(err)}`);
    } finally {
      this.running = false;
    }
  }

  /** Idempotent: bir daqiqada qayta ishga tushirish ikkinchi push bermaydi. */
  async sweep(now: Date = new Date()): Promise<RollCallPushSummary> {
    const day = tashkentDay(now);
    const minute = tashkentMinute(now);
    const [schools, leftovers] = await Promise.all([
      this.prisma.school.findMany({
        where: { status: 'ACTIVE', absenceMode: { in: ['SHADOW', 'ROLLCALL'] } },
        select: {
          id: true,
          rollCallWindowMinutes: true,
          shifts: { select: { weekdays: true, periods: true } },
          holidays: { where: { date: day }, select: { date: true } },
        },
      }),
      this.prisma.schoolStaffPushQueue.groupBy({ by: ['schoolId'], where: { kind: KIND, status: { in: ['PENDING', 'HELD'] } } }),
    ]);
    const total: RollCallPushSummary = { enqueued: 0, cancelled: 0 };
    const pending = new Set(leftovers.map((l) => l.schoolId));
    const open = new Set(schools.filter((s) => windowMayBeOpen(s, day, minute)).map((s) => s.id));
    // Oyna hech qayerda ochiq bo'lmagan, yo'qlamasi o'chirilgan (AUTO) yoki faol bo'lmagan maktabda qolgan kutayotgan
    // pushlar — endi kerak emas.
    for (const schoolId of pending) {
      if (!open.has(schoolId)) total.cancelled += await this.queue.retainOnly({ schoolId, kind: KIND, keep: [] });
    }
    for (const school of schools) {
      if (!open.has(school.id)) continue;
      try {
        const result = await this.sweepSchool(school.id, school.rollCallWindowMinutes, day, minute);
        total.enqueued += result.enqueued;
        total.cancelled += result.cancelled;
      } catch (err) {
        this.logger.warn(`yo'qlama pushlari (${school.id}): ${String(err)}`);
      }
    }
    return total;
  }

  private async sweepSchool(schoolId: string, windowMinutes: number, day: string, minute: number): Promise<RollCallPushSummary> {
    const classes = await this.prisma.schoolClass.findMany({ where: { schoolId }, select: { id: true } });
    const [lessons, taken] = await Promise.all([
      firstLessonsOf(this.prisma, schoolId, classes.map((c) => c.id), day),
      this.prisma.schoolRollCall.findMany({ where: { schoolId, date: day }, select: { classId: true } }),
    ]);
    const takenClasses = new Set(taken.map((r) => r.classId));
    const due: DuePush[] = lessons.flatMap((lesson) => {
      const step = lesson.takerId ? dueRollCallPush(hhmmToMinutes(lesson.lessonStart), windowMinutes, minute, takenClasses.has(lesson.classId)) : null;
      return step && lesson.takerId ? [{ classId: lesson.classId, staffId: lesson.takerId, dedupeKey: rollCallPushKey(step, lesson.classId, day), step }] : [];
    });
    const cancelled = await this.queue.retainOnly({ schoolId, kind: KIND, keep: due.map(({ staffId, dedupeKey }) => ({ staffId, dedupeKey })) });
    if (due.length === 0) return { enqueued: 0, cancelled };
    const existing = await this.prisma.schoolStaffPushQueue.findMany({
      where: { schoolId, kind: KIND, dedupeKey: { in: due.map((d) => d.dedupeKey) } },
      select: { staffId: true, dedupeKey: true },
    });
    const queued = new Set(existing.map((e) => `${e.staffId}|${e.dedupeKey}`));
    let enqueued = 0;
    for (const push of due) {
      if (queued.has(`${push.staffId}|${push.dedupeKey}`)) continue;
      // `step` — ilova eslatmani ajratadi (START — boshlanish, REMINDER — +10 dagi eslatma).
      const data = { classId: push.classId, step: push.step };
      await this.queue.enqueue({ schoolId, staffId: push.staffId, kind: KIND, urgency: 'NOW', classId: push.classId, dedupeKey: push.dedupeKey, data });
      enqueued += 1;
    }
    return { enqueued, cancelled };
  }
}
