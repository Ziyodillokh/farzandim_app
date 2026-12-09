// Sinflarning bugungi 1-darsi va yo'qlama oluvchisi (TZ U37): yo'qlama servisi (oyna, oluvchi) va «kelmadi» cron'i
// (ROLLCALL rejimida tasdiqlanmagan sinf oyna yopilguncha kutadi — U40) bir xil qoidani ishlatadi.
// Oluvchi — 1-darsning o'qituvchisi (P16: qo'lda bog'langan yoki dars yuklamasidan bir ma'noli), aniqlanmasa (bo'lingan
// guruh, bog'lanmagan dars) — sinf rahbari. Darssiz yoki dam olish kunidagi sinf natijada yo'q.

import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { isoWeekday } from '../../common/time/tashkent';
import { resolveLessonTeacher } from '../timetable/lesson-teacher';
import { teachingCandidatesOf } from '../timetable/teaching-candidates';
import { lessonPeriods, parsePeriods } from '../timetable/timetable-rules';
import { dayOffOf } from '../timetable/timetable-view';

type Db = Prisma.TransactionClient | PrismaService;

export interface FirstLesson {
  classId: string;
  className: string;
  periodNo: number;
  /** Toshkent, "HH:MM". */
  lessonStart: string;
  takerId: string | null;
}

export async function firstLessonsOf(db: Db, schoolId: string, classIds: readonly string[], day: string): Promise<FirstLesson[]> {
  if (classIds.length === 0) return [];
  const [classes, lessons, holidays, candidates] = await Promise.all([
    db.schoolClass.findMany({
      where: { schoolId, id: { in: [...classIds] } },
      select: { id: true, name: true, homeroomStaffId: true, shift: true },
    }),
    db.schoolTimetableLesson.findMany({
      where: { schoolId, classId: { in: [...classIds] }, weekday: isoWeekday(day) },
      orderBy: { periodNo: 'asc' },
    }),
    db.schoolHoliday.findMany({ where: { schoolId, date: day }, select: { date: true, name: true } }),
    teachingCandidatesOf(db, schoolId, classIds, day),
  ]);
  const holidayMap = new Map(holidays.map((h) => [h.date, h.name]));
  const result: FirstLesson[] = [];
  for (const cls of classes) {
    if (!cls.shift || dayOffOf(day, cls.shift, holidayMap)) continue;
    const periods = lessonPeriods(parsePeriods(cls.shift.periods));
    const first = lessons
      .filter((l) => l.classId === cls.id)
      .map((l) => ({ lesson: l, period: periods.find((p) => p.no === l.periodNo) }))
      .find((x) => x.period);
    if (!first?.period) continue;
    const teacher = resolveLessonTeacher(first.lesson, candidates.get(cls.id) ?? [])?.staffId ?? null;
    result.push({ classId: cls.id, className: cls.name, periodNo: first.lesson.periodNo, lessonStart: first.period.start, takerId: teacher ?? cls.homeroomStaffId });
  }
  return result;
}
