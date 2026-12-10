// Xodimlarning bugungi dars oynalari (daqiqa, Toshkent) — dispetcher «hozir darsdami» deb so'raydi (TZ U42: dars paytida
// shoshilinch bo'lmagan push yo'q). Dars jadvalida xodimga tushgan darslar (P16: qo'lda bog'langan yoki yuklamadan
// bir ma'noli topilgan); bugun o'rinbosar tayinlangan dars — o'rinbosarniki (P29c). Sinf smenasi bugun ishlamasa yoki
// bayram bo'lsa — dars yo'q.

import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { isoWeekday } from '../../common/time/tashkent';
import { activeTeachingWhere } from '../auth/staff-scope';
import { hhmmToMinutes } from '../school-mode/school-mode-time';
import { daySubstitutions, substituteMap, substitutionKey } from '../timetable/day-substitutions';
import { resolveLessonTeacher } from '../timetable/lesson-teacher';
import { teachingCandidatesOf } from '../timetable/teaching-candidates';
import { lessonPeriods, parsePeriods } from '../timetable/timetable-rules';
import { dayOffOf } from '../timetable/timetable-view';

type Db = Prisma.TransactionClient | PrismaService;

export interface MinuteWindow {
  start: number;
  end: number;
}

export async function lessonWindowsOf(
  db: Db,
  schoolId: string,
  staffIds: readonly string[],
  day: string,
  holidays: ReadonlyMap<string, string>,
): Promise<Map<string, MinuteWindow[]>> {
  const windows = new Map<string, MinuteWindow[]>();
  if (staffIds.length === 0) return windows;
  const [assignments, covering] = await Promise.all([
    db.schoolTeachingAssignment.findMany({
      where: { schoolId, staffId: { in: [...staffIds] }, ...activeTeachingWhere(day) },
      select: { classId: true },
    }),
    // Bugun o'rinbosar bo'lib kiradigan sinflar (yuklamasi bo'lmasa ham).
    daySubstitutions(db, schoolId, day, { staffIds }),
  ]);
  const classIds = [...new Set([...assignments.map((a) => a.classId), ...covering.map((s) => s.classId)])];
  if (classIds.length === 0) return windows;

  const [classes, lessons, candidates, substitutions] = await Promise.all([
    db.schoolClass.findMany({ where: { schoolId, id: { in: classIds } }, select: { id: true, shift: true } }),
    db.schoolTimetableLesson.findMany({ where: { schoolId, classId: { in: classIds }, weekday: isoWeekday(day) } }),
    teachingCandidatesOf(db, schoolId, classIds, day),
    // Shu sinflardagi hamma o'rinbosar: darsini boshqa xodim o'tsa — jadvaldagi o'qituvchi bu paytda darsda emas.
    daySubstitutions(db, schoolId, day, { classIds }),
  ]);
  const shiftOf = new Map(classes.map((c) => [c.id, c.shift]));
  const substitute = substituteMap(substitutions);
  const wanted = new Set(staffIds);

  for (const lesson of lessons) {
    const staffId =
      substitute.get(substitutionKey(lesson.classId, lesson.periodNo)) ??
      resolveLessonTeacher(lesson, candidates.get(lesson.classId) ?? [])?.staffId;
    const shift = shiftOf.get(lesson.classId);
    if (!staffId || !wanted.has(staffId) || !shift || dayOffOf(day, shift, holidays)) continue;
    const period = lessonPeriods(parsePeriods(shift.periods)).find((p) => p.no === lesson.periodNo);
    if (!period) continue;
    windows.set(staffId, [...(windows.get(staffId) ?? []), { start: hhmmToMinutes(period.start), end: hhmmToMinutes(period.end) }]);
  }
  return windows;
}

export const inAnyWindow = (windows: readonly MinuteWindow[] | undefined, minute: number): boolean =>
  (windows ?? []).some((w) => minute >= w.start && minute < w.end);
