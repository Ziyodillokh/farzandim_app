// Xodimning «Hafta» ekrani («Parvoz Ustoz»): tanlangan Toshkent haftasining har kuni — o'z darslari, «Bugun» bilan bir xil
// qoida (`lessonsOfDay`): jadval bo'yicha uniki (o'sha kunning faol dars yuklamalaridan aniqlangan o'qituvchi), o'sha kuni
// boshqa xodim o'rinbosar bo'lgan darslarsiz va u o'rinbosar bo'lgan darslar bilan (`substitute: true`). Bayram — nomi
// bilan, darssiz. Faqat o'zi haqida (ruxsatsiz, `MOBILE_ROUTES` da `self`).

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/database/prisma.service';
import { addDays, isoWeekday, isoWeekStart, tashkentDay } from '../../common/time/tashkent';
import { AttendanceClock } from '../attendance/attendance-time';
import { SchoolActor } from '../auth/school-actor';
import { parseOrThrow } from '../common/school-zod';
import { substituteMap, substitutionsBetween } from '../timetable/day-substitutions';
import { resolveLessonTeacher } from '../timetable/lesson-teacher';
import { teachingCandidatesOf } from '../timetable/teaching-candidates';
import { byLessonStart, lessonsOfDay, TodayLesson, weekDates } from './me-today.rules';
import { meWeekQuerySchema } from './me.schemas';

const SUNDAY = 7;

export interface MeWeekDay {
  date: string;
  /** ISO hafta kuni: 1 — dushanba … 7 — yakshanba. */
  weekday: number;
  /** Maktab bayrami nomi (darslar bo'sh) yoki `null`. */
  holiday: string | null;
  lessons: TodayLesson[];
}

export interface MeWeek {
  /** Haftaning dushanbasi (Toshkent). */
  weekStart: string;
  days: MeWeekDay[];
}

@Injectable()
export class MeWeekService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: AttendanceClock,
  ) {}

  async week(actor: SchoolActor, query: unknown): Promise<MeWeek> {
    const { date } = parseOrThrow(meWeekQuerySchema, query ?? {});
    const weekStart = isoWeekStart(date ?? tashkentDay(this.clock.now()));
    const weekEnd = addDays(weekStart, SUNDAY - 1);
    const { schoolId, staffId } = actor;

    // Haftaning istalgan kunida faol bo'lgan dars yuklamalari sinflari (kelgusi hafta uchun — bugungi vakolat emas).
    const assignments = await this.prisma.schoolTeachingAssignment.findMany({
      where: { schoolId, staffId, startsOn: { lte: weekEnd }, OR: [{ endsOn: null }, { endsOn: { gte: weekStart } }] },
      select: { classId: true },
    });
    const teaching = [...new Set(assignments.map((a) => a.classId))];
    const [substitutions, holidayRows] = await Promise.all([
      substitutionsBetween(this.prisma, schoolId, weekStart, weekEnd, { classIds: teaching, staffIds: [staffId] }),
      this.prisma.schoolHoliday.findMany({ where: { schoolId, date: { gte: weekStart, lte: weekEnd } }, select: { date: true, name: true } }),
    ]);
    const lessonClassIds = [...new Set([...teaching, ...substitutions.filter((s) => s.staffId === staffId).map((s) => s.classId)])];
    const classIds = [...new Set([...actor.homeroomClassIds, ...lessonClassIds])];
    const [classes, lessons] = await Promise.all([
      this.prisma.schoolClass.findMany({ where: { schoolId, id: { in: classIds } }, select: { id: true, name: true, shift: true } }),
      this.prisma.schoolTimetableLesson.findMany({ where: { schoolId, classId: { in: lessonClassIds } } }),
    ]);

    const dates = weekDates(weekStart, classes.some((c) => c.shift.weekdays.includes(SUNDAY)));
    // Darsning o'qituvchisi — o'sha kunning faol dars yuklamalaridan (hafta o'rtasida tugagan / boshlangan yuklama ham to'g'ri).
    const candidatesByDay = await Promise.all(dates.map((day) => teachingCandidatesOf(this.prisma, schoolId, lessonClassIds, day)));
    const classById = new Map(classes.map((c) => [c.id, c]));
    const holidays = new Map(holidayRows.map((h) => [h.date, h.name]));

    const days = dates.map((day, i): MeWeekDay => {
      const holiday = holidays.get(day) ?? null;
      const candidates = candidatesByDay[i]!;
      const lessonsToday = holiday
        ? []
        : lessonsOfDay({
            day,
            staffId,
            lessons,
            teacherOf: (l) => resolveLessonTeacher(l, candidates.get(l.classId) ?? [])?.staffId ?? null,
            substitutes: substituteMap(substitutions.filter((s) => s.date === day)),
            classes: classById,
            holidays,
          }).sort(byLessonStart);
      return { date: day, weekday: isoWeekday(day), holiday, lessons: lessonsToday };
    });
    return { weekStart, days };
  }
}
