import { z } from 'zod';

import { isCalendarDate, msg } from './common';

/** Ma'lum fanlar (kichik harfli kalitlar) — backend shartnomasi. Boshqa fan — erkin matn. */
export const TIMETABLE_SUBJECT_KEYS = [
  'math',
  'native',
  'english',
  'russian',
  'history',
  'biology',
  'chemistry',
  'physics',
  'geography',
  'informatics',
] as const;

export type TimetableSubjectKey = (typeof TIMETABLE_SUBJECT_KEYS)[number];

export const TIMETABLE_WEEKDAYS = [1, 2, 3, 4, 5, 6] as const;

export const TIMETABLE_SUBJECT_MAX = 60;
export const TIMETABLE_ROOM_MAX = 20;
export const TIMETABLE_TEACHER_MAX = 80;
/** Bir kunda eng ko'pi bilan shuncha dars davri (himoya chegarasi). */
export const TIMETABLE_MAX_PERIOD_NO = 20;

const optionalField = (max: number) =>
  z
    .string()
    .trim()
    .max(max, msg.tooLong)
    .nullish()
    .transform((v) => (v ? v : undefined));

const lessonSchema = z.object({
  weekday: z.number().int().min(1).max(6),
  periodNo: z.number().int().min(1).max(TIMETABLE_MAX_PERIOD_NO),
  subject: z.string({ required_error: msg.required }).trim().min(1, msg.required).max(TIMETABLE_SUBJECT_MAX, msg.tooLong),
  room: optionalField(TIMETABLE_ROOM_MAX),
  teacherName: optionalField(TIMETABLE_TEACHER_MAX),
});

/** `PUT` tanasi: dars ro'yxati; (kun, davr) juftligi takrorlanmasligi shart. */
export const timetableInputSchema = z
  .object({ lessons: z.array(lessonSchema).max(TIMETABLE_WEEKDAYS.length * TIMETABLE_MAX_PERIOD_NO) })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.lessons.forEach((lesson, index) => {
      const key = `${lesson.weekday}:${lesson.periodNo}`;
      if (seen.has(key)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['lessons', index], message: 'duplicate lesson' });
      seen.add(key);
    });
  });

export type TimetableParsed = z.output<typeof timetableInputSchema>;

/** `PATCH .../lessons/:id/teacher` tanasi (backend `lessonTeacherInputSchema`): avtomatik yoki qo'lda (`null` — o'qituvchisiz). */
export const lessonTeacherInputSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('AUTO') }),
  z.object({ mode: z.literal('PINNED'), staffId: z.string().trim().min(1, msg.required).max(64, msg.tooLong).nullable() }),
]);

/** O'rinbosarni bugundan shuncha kun oldinga tayinlash mumkin (backend `SUBSTITUTION_DAYS_AHEAD`). */
export const SUBSTITUTION_DAYS_AHEAD = 60;

const idField = z.string({ required_error: msg.required }).trim().min(1, msg.required).max(64, msg.tooLong);

/**
 * `POST /school/timetable/substitutions` tanasi (backend `substitutionInputSchema`): sinfning shu kundagi `periodNo`-darsini
 * `staffId` o'tadi. Sana oralig'i, o'quv kuni va jadvaldagi dars — servisda tekshiriladi.
 */
export const substitutionInputSchema = z.object({
  classId: idField,
  date: z.string({ required_error: msg.required }).trim().min(1, msg.required).refine(isCalendarDate, msg.date),
  periodNo: z
    .number({ required_error: msg.required, invalid_type_error: msg.required })
    .int(msg.required)
    .min(1, msg.required)
    .max(TIMETABLE_MAX_PERIOD_NO, msg.required),
  staffId: idField,
});

export type SubstitutionParsed = z.output<typeof substitutionInputSchema>;
