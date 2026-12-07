// Uy ishi muddati — standart (TZ U20): shu fanning sinf jadvalidagi keyingi darsi (bugundan keyin), u bo'lmasa keyingi
// o'quv kuni. Sinf smenasi ishlamaydigan kunlar va bayramlar o'tkazib yuboriladi. Sof funksiya.

import { SchoolSubjectKey } from '@prisma/client';
import { addDays, isoWeekday } from '../../common/time/tashkent';
import { isSchoolDay } from '../school-mode/school-mode-time';
import { subjectKeysOf } from '../timetable/lesson-teacher';

/** Keyingi dars shuncha kun ichida qidiriladi (ikki o'quv haftasi). */
const SEARCH_DAYS = 14;

export interface DueDateInput {
  today: string;
  shift: { weekdays: number[] };
  holidays: ReadonlyArray<{ date: string }>;
  /** Sinfning haftalik dars jadvali. */
  lessons: ReadonlyArray<{ weekday: number; subject: string }>;
  subject: SchoolSubjectKey | null;
}

export function defaultDueDate(input: DueDateInput): string {
  const days = Array.from({ length: SEARCH_DAYS }, (_, i) => addDays(input.today, i + 1)).filter((day) =>
    isSchoolDay(day, input.shift, input.holidays),
  );
  const subject = input.subject;
  const nextLesson = subject
    ? days.find((day) => input.lessons.some((l) => l.weekday === isoWeekday(day) && subjectKeysOf(l.subject).includes(subject)))
    : undefined;
  return nextLesson ?? days[0] ?? addDays(input.today, 1);
}
