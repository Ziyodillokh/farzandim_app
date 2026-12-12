// Dars jadvali kirish sxemalari. Xabarlar — panel i18n kalitlari (`errors.form.*`).

import { LearningSubject } from '@prisma/client';
import { z } from 'zod';
import { isDayKey } from '../../common/time/tashkent';
import { msg } from '../common/school-zod';

export const TIMETABLE_MAX_WEEKDAY = 6;
export const MAX_SUBJECT = 60;
export const MAX_ROOM = 20;
export const MAX_TEACHER = 80;
/** Bitta sinf haftasi: 6 kun x eng ko'pi bilan shuncha dars. */
export const MAX_LESSONS = 6 * 15;

export const timetableMsg = {
  weekday: 'errors.form.invalidWeekday',
  period: 'errors.form.invalidPeriod',
  duplicate: 'errors.form.duplicate',
} as const;

/** Fan kalitlari: `LearningSubject` kichik harfda ('math', 'english', ...). */
export const SUBJECT_KEYS: ReadonlySet<string> = new Set(Object.values(LearningSubject).map((s) => s.toLowerCase()));

const optionalName = (max: number) =>
  z
    .string()
    .trim()
    .max(max, msg.tooLong)
    .nullish()
    .transform((v) => (v ? v : null));

export const lessonInputSchema = z.object({
  weekday: z.number({ error: msg.required }).int(timetableMsg.weekday).min(1, timetableMsg.weekday).max(TIMETABLE_MAX_WEEKDAY, timetableMsg.weekday),
  periodNo: z.number({ error: msg.required }).int(timetableMsg.period).min(1, timetableMsg.period).max(30, timetableMsg.period),
  subject: z.string({ error: msg.required }).trim().min(1, msg.required).max(MAX_SUBJECT, msg.tooLong),
  room: optionalName(MAX_ROOM),
  teacherName: optionalName(MAX_TEACHER),
  /**
   * Darsning o'qituvchisi (xodim): yuborilmasa — eski tartib (shu katakdagi qo'lda bog'lanish, fan o'zgarmagan bo'lsa,
   * qoladi); `null` — bog'lanmagan (avtomatik); id — qo'lda bog'langan. `teaching.manage` egasi saqlasa, sinfning dars
   * yuklamasi shu tanlovlarga moslanadi (`timetable-teaching-sync.ts`).
   */
  teacherStaffId: z.string().trim().min(1, msg.required).max(64, msg.tooLong).nullish(),
});

export const timetableInputSchema = z.object({
  lessons: z.array(lessonInputSchema, { error: msg.required }).max(MAX_LESSONS, msg.tooLong),
});

export type LessonInput = z.output<typeof lessonInputSchema>;

/**
 * Darsning o'qituvchisi (TZ P16, `teaching.manage`): `AUTO` — avtomatik moslashga qaytarish; `PINNED` — qo'lda
 * bog'lash (`staffId: null` — «o'qituvchi yo'q», avtomatik ham qo'yilmaydi).
 */
export const lessonTeacherInputSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('AUTO') }),
  z.object({ mode: z.literal('PINNED'), staffId: z.string({ error: msg.required }).trim().min(1, msg.required).max(64, msg.tooLong).nullable() }),
]);

export type LessonTeacherInput = z.output<typeof lessonTeacherInputSchema>;

/** Bola ilovasi: `?date=YYYY-MM-DD` (bo'sh — bugun, Toshkent). */
export const timetableDayQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, msg.date)
    .optional(),
});

const idSchema = z.string({ error: msg.required }).trim().min(1, msg.required).max(64, msg.tooLong);

/** Dars o'rinbosari (TZ U37, P29c): sinfning shu kundagi `periodNo`-darsini `staffId` o'tadi. */
export const substitutionInputSchema = z.object({
  classId: idSchema,
  date: z.string({ error: msg.required }).refine(isDayKey, msg.date),
  periodNo: z.number({ error: msg.required }).int(timetableMsg.period).min(1, timetableMsg.period).max(30, timetableMsg.period),
  staffId: idSchema,
});

export const substitutionQuerySchema = z.object({ classId: idSchema.optional() });
