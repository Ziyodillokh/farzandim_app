// O'qituvchining «Bugun» (TZ U10, U11) va «Hafta» ekranlari uchun sof funksiyalar: kunning darslari (o'rinbosarlik bilan),
// bugungi darslar holati va ma'lumot xatolari (dars yuklamasi bor, lekin jadvalda o'sha fan darsi yo'q). Vaqt — Toshkent
// kunidagi daqiqa.

import { SchoolSubjectKey } from '@prisma/client';
import { addDays, isoWeekday } from '../../common/time/tashkent';
import { hhmmToMinutes } from '../school-mode/school-mode-time';
import { substitutionKey } from '../timetable/day-substitutions';
import { subjectKeysOf } from '../timetable/lesson-teacher';
import { lessonPeriods, parsePeriods } from '../timetable/timetable-rules';
import { dayOffOf } from '../timetable/timetable-view';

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

/** Jadval qatori — kun darsini qurish uchun yetarli maydonlar (`SchoolTimetableLesson`). */
export interface LessonSlot {
  id: string;
  classId: string;
  weekday: number;
  periodNo: number;
  subject: string;
  room: string | null;
}

/** Darsning sinfi: nomi va smenasi (ish kunlari, qo'ng'iroq jadvali — `SchoolShift.periods`). */
export interface LessonClass {
  name: string;
  shift: { weekdays: readonly number[]; periods: unknown };
}

export interface DayLessonsInput<L extends LessonSlot> {
  /** Toshkent kuni, `YYYY-MM-DD`. */
  day: string;
  staffId: string;
  /** Sinflarning haftalik jadvali (kun bo'yicha shu yerda saralanadi). */
  lessons: readonly L[];
  /** Jadval bo'yicha o'qituvchi — shu kunning faol dars yuklamalaridan (`resolveLessonTeacher`). */
  teacherOf: (lesson: L) => string | null;
  /** Shu kunning o'rinbosarlari: `sinf:davr` → xodim (`substituteMap`). */
  substitutes: ReadonlyMap<string, string>;
  classes: ReadonlyMap<string, LessonClass>;
  /** Maktab bayramlari: kun → nomi. */
  holidays: ReadonlyMap<string, string>;
}

/**
 * [day] da xodim o'tadigan darslar (tartibsiz): jadval bo'yicha uniki — shu kuni boshqa o'rinbosar bo'lmasa, va u o'rinbosar
 * bo'lgan darslar (`substitute: true`, jadvalda boshqa o'qituvchiniki). Sinfning dam olish kuni yoki bayram va qo'ng'iroq
 * jadvalida endi yo'q davr (vaqtini bilib bo'lmaydi) — o'tkazib yuboriladi.
 */
export function lessonsOfDay<L extends LessonSlot>(input: DayLessonsInput<L>): TodayLesson[] {
  const weekday = isoWeekday(input.day);
  return input.lessons
    .filter((l) => l.weekday === weekday)
    .flatMap((l): TodayLesson[] => {
      const covering = input.substitutes.get(substitutionKey(l.classId, l.periodNo));
      const scheduled = input.teacherOf(l);
      // O'rinbosar bo'lsa — darsni u o'tadi (men emas yoki men — boshqaning o'rniga).
      if ((covering ?? scheduled) !== input.staffId) return [];
      const cls = input.classes.get(l.classId);
      if (!cls || dayOffOf(input.day, cls.shift, input.holidays)) return [];
      const period = lessonPeriods(parsePeriods(cls.shift.periods)).find((p) => p.no === l.periodNo);
      if (!period) return [];
      return [
        {
          lessonId: l.id,
          classId: l.classId,
          className: cls.name,
          subject: l.subject,
          room: l.room,
          periodNo: l.periodNo,
          start: period.start,
          end: period.end,
          ...(covering === input.staffId && scheduled !== input.staffId && { substitute: true as const }),
        },
      ];
    });
}

const WORKWEEK_DAYS = 6;
const FULL_WEEK_DAYS = 7;

/** «Hafta» kunlari: dushanba–shanba, yakshanba — faqat xodim sinflaridan biri yakshanba ham ishlasa (`withSunday`). */
export function weekDates(weekStart: string, withSunday: boolean): string[] {
  return Array.from({ length: withSunday ? FULL_WEEK_DAYS : WORKWEEK_DAYS }, (_, i) => addDays(weekStart, i));
}

/** Boshlanish vaqti, keyin dars raqami va sinf nomi bo'yicha (bir vaqtda ikki smenadagi darslar ham barqaror tartibda). */
export const byLessonStart = (a: TodayLesson, b: TodayLesson) =>
  hhmmToMinutes(a.start) - hhmmToMinutes(b.start) || a.periodNo - b.periodNo || a.className.localeCompare(b.className);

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
