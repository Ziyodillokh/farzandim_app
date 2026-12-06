import type { BellPeriod, TimetableLessonTeacher, TimetableLessonView } from '@/data/contracts';
import { cellKey, type Grid, lessonPeriods, sameCell, toGrid } from './grid';

/** Katakdagi saqlangan darsning o'qituvchi holati (server ma'lumoti, TZ P16). */
export type TeacherCell = { lessonId: string; teacher: TimetableLessonTeacher | null; pinned: boolean };

/**
 * Kalit (`"kun:davr"`) → o'qituvchi holati. Faqat qoralamada o'zgarmagan saqlangan kataklar: fan/xona/ism tahrirlangan,
 * yangi yoki o'chirilgan katakning o'qituvchisi jadval saqlangandan keyin aniqlanadi (bog'lash ham shundan keyin).
 */
export function teacherCells(lessons: readonly TimetableLessonView[], draft: Grid): Readonly<Record<string, TeacherCell>> {
  const saved = toGrid(lessons);
  return Object.fromEntries(
    lessons.flatMap((lesson) => {
      const key = cellKey(lesson.weekday, lesson.periodNo);
      const current = draft[key];
      return current && sameCell(current, saved[key]) ? [[key, { lessonId: lesson.id, teacher: lesson.teacher, pinned: lesson.teacherPinned }]] : [];
    }),
  );
}

/**
 * Ilovada hech kimning «Bugun»iga tushmaydigan darslar: o'qituvchisi aniqlanmagan (qo'lda «o'qituvchisiz» qilinganlari
 * hisoblanmaydi — bu ataylab). Faqat smenaning dars davrlariga to'g'ri keladiganlari (jadvalda ko'rinadigani).
 */
export function unresolvedCount(lessons: readonly TimetableLessonView[], periods: readonly BellPeriod[]): number {
  const known = new Set(lessonPeriods(periods).map((p) => p.no));
  return lessons.filter((l) => known.has(l.periodNo) && l.teacher === null && !l.teacherPinned).length;
}
