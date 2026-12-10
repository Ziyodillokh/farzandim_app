// O'qituvchining «Bugun» ekrani (TZ U10, U11) uchun sof funksiyalar: bugungi darslar holati va ma'lumot xatolari
// (dars yuklamasi bor, lekin jadvalda o'sha fan darsi yo'q). Vaqt — Toshkent kunidagi daqiqa.

import { SchoolSubjectKey } from '@prisma/client';
import { hhmmToMinutes } from '../school-mode/school-mode-time';
import { subjectKeysOf } from '../timetable/lesson-teacher';

export interface TodayLesson {
  lessonId: string;
  classId: string;
  className: string;
  subject: string;
  room: string | null;
  periodNo: number;
  start: string;
  end: string;
  /** Bugun o'rinbosar sifatida (panelda tayinlangan, P29c) — jadvalda boshqa o'qituvchining darsi. */
  substitute?: true;
}

/** `DONE` — tugagan, `NOW` — ketmoqda, `NEXT` — keyingisi (bittasi), `LATER` — undan keyingilar. */
export type LessonState = 'DONE' | 'NOW' | 'NEXT' | 'LATER';

export function lessonStates<T extends Pick<TodayLesson, 'start' | 'end'>>(lessons: readonly T[], minute: number): (T & { state: LessonState })[] {
  const sorted = [...lessons].sort((a, b) => hhmmToMinutes(a.start) - hhmmToMinutes(b.start));
  let nextGiven = false;
  return sorted.map((lesson) => {
    const start = hhmmToMinutes(lesson.start);
    const end = hhmmToMinutes(lesson.end);
    if (minute >= end) return { ...lesson, state: 'DONE' as const };
    if (minute >= start) return { ...lesson, state: 'NOW' as const };
    if (!nextGiven) {
      nextGiven = true;
      return { ...lesson, state: 'NEXT' as const };
    }
    return { ...lesson, state: 'LATER' as const };
  });
}

/**
 * Qo'ng'iroq bosqichi qaysi darsning smenasi bo'yicha: hozirgi, bo'lmasa keyingi, bo'lmasa oxirgi tugagan (ikki smenada
 * dars beradigan o'qituvchida kunning birinchi darsi emas).
 */
export function bellLesson<T extends { state: LessonState }>(lessons: readonly T[]): T | undefined {
  return lessons.find((l) => l.state === 'NOW') ?? lessons.find((l) => l.state === 'NEXT') ?? [...lessons].reverse().find((l) => l.state === 'DONE');
}

export interface MyAssignment {
  classId: string;
  className: string;
  subject: SchoolSubjectKey | null;
}

export interface DataIssue {
  kind: 'ASSIGNMENT_WITHOUT_LESSONS';
  classId: string;
  className: string;
  subject: SchoolSubjectKey | null;
}

/**
 * Dars yuklamasi bor, lekin haftalik jadvalda xodimga tushgan o'sha fan darsi yo'q (TZ U11 «jadvalda darsi yo'q dars
 * yuklamasi»). Fani belgilanmagan yoki boshlang'ich (PRIMARY) yuklama, fani tanilmagan dars (masalan, «Chet tili (guruh)») —
 * sinfda xodimga tushgan istalgan dars yetarli: noto'g'ri «xato» ko'rsatgandan ko'ra ko'rsatmagan yaxshi.
 */
export function assignmentIssues(assignments: readonly MyAssignment[], myLessons: ReadonlyArray<{ classId: string; subject: string }>): DataIssue[] {
  const seen = new Set<string>();
  return assignments.flatMap((a): DataIssue[] => {
    const key = `${a.classId}:${a.subject ?? '-'}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const covered = myLessons.some((l) => {
      if (l.classId !== a.classId) return false;
      const keys = subjectKeysOf(l.subject);
      return a.subject === null || a.subject === SchoolSubjectKey.PRIMARY || keys.length === 0 || keys.includes(a.subject);
    });
    return covered ? [] : [{ kind: 'ASSIGNMENT_WITHOUT_LESSONS', classId: a.classId, className: a.className, subject: a.subject }];
  });
}
