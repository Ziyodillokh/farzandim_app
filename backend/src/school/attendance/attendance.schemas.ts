// Davomat kirish sxemalari (panel `school-panel/src/data/schemas/attendance.ts`)
// + so'rov parametrlari. Xabarlar — panel i18n kalitlari.

import { z } from 'zod';
import { isDayKey } from '../../common/time/tashkent';
import { hhmmSchema, isoDateSchema, msg, requiredText } from '../common/school-zod';
import { ROLL_CALL_MARKS, ROLL_CALL_WINDOW } from './roll-call.rules';

export const ATTENDANCE_STATUSES = ['PRESENT', 'LATE', 'ABSENT', 'LEFT_EARLY', 'EXCUSED'] as const;

/** Erta ketishni rad etishning tayyor sabablari (TZ U32; Prisma `EarlyExitRejectReason`). */
export const EARLY_EXIT_REJECT_REASONS = ['PICKUP_UNVERIFIED', 'CALL_SCHOOL', 'IMPORTANT_LESSON', 'TIME_UNSUITABLE'] as const;

export const idSchema = z.string({ error: msg.required }).trim().min(1, msg.required).max(64, msg.tooLong);
const statusSchema = z.enum(ATTENDANCE_STATUSES, { error: msg.required });

/** Haqiqiy kalendar kuni (`2026-02-30`, `2026-13-45` emas). */
export const dayKeySchema = isoDateSchema.refine(isDayKey, msg.date);

/** `"2026-10"` — oy 01–12. */
export const monthSchema = z.string({ error: msg.required }).regex(/^\d{4}-(0[1-9]|1[0-2])$/, msg.date);

export const correctionSchema = z.object({
  studentId: idSchema,
  date: dayKeySchema,
  status: statusSchema,
  reason: requiredText(200),
});

export const earlyExitInputSchema = z.object({
  studentId: idSchema,
  time: hhmmSchema,
  reason: requiredText(160),
  pickupBy: requiredText(80),
});

/**
 * Qo'lda belgilash (bugun): mavjud holatni o'zgartirishda sabab servisda talab qilinadi. `expectedStatus` (ilova, TZ
 * U29) — ro'yxat ko'rsatgan holat (`null` — «Kutilmoqda», yozuv yo'q); oraliqda o'zgargan bo'lsa (karta tegildi) — 409.
 */
export const markSchema = z.object({
  studentId: idSchema,
  status: statusSchema,
  reason: z.string().trim().max(200, msg.tooLong).default(''),
  expectedStatus: statusSchema.nullable().optional(),
});

/**
 * Ziddiyatni hal qilish (TZ U31): holatsiz — yozuv shundayligicha tasdiqlanadi; holat bilan — tuzatish (sabab berilmasa,
 * ziddiyatdan tuziladi).
 */
export const conflictResolveSchema = z.object({
  status: statusSchema.optional(),
  reason: z.string().trim().max(200, msg.tooLong).optional(),
});

/**
 * Erta ketish qarori. Ilovada (MOBILE) tasdiq — PIN / biometrikadan keyingi qayta tasdiq imzosi (`X-Step-Up`, TZ U32, U62);
 * `confirm` eski ilovalar uchun qabul qilinadi, lekin talab qilinmaydi. Rad etish ilovada tayyor sabab bilan; panelda ixtiyoriy.
 */
export const decisionSchema = z.object({
  approve: z.boolean({ error: msg.required }),
  confirm: z.boolean().optional(),
  rejectReason: z.enum(EARLY_EXIT_REJECT_REASONS, { error: msg.required }).optional(),
});

export const kioskCheckInSchema = z.object({ code: requiredText(64) });

export const childCheckInSchema = z.object({ token: z.string({ error: msg.required }).trim().min(1, msg.required).max(512, msg.tooLong) });

// ─── So'rov (query) parametrlari ────────────────────────────────────

export const dayQuerySchema = z.object({ date: dayKeySchema.optional() });

/** Sinf ro'yxati tartibi: ism bo'yicha yoki «Kutilmoqda»dagilar yuqorida (ilova, TZ U29). */
export const classDayOrderSchema = z.object({ order: z.enum(['name', 'waiting']).default('name') });

export const feedQuerySchema = z.object({
  classId: z.string().trim().min(1).max(64).optional(),
  kind: z.enum(['IN', 'OUT']).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50),
});

export const conflictQuerySchema = z.object({ classId: z.string().trim().min(1).max(64).optional() });

export const earlyExitQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  classId: z.string().trim().min(1).max(64).optional(),
});

export const limitQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export const monthReportQuerySchema = z.object({ month: monthSchema, classId: idSchema });

export const studentMonthQuerySchema = z.object({ month: monthSchema });

/** Bola ilovasi: `?month=YYYY-MM`, bo'sh bo'lsa joriy oy. */
export const childMonthQuerySchema = z.object({ month: monthSchema.optional() });

export const trendQuerySchema = z.object({
  daysBack: z.coerce.number().int().min(0).max(120).default(14),
});

export const kioskSearchQuerySchema = z.object({ q: z.string().max(100).default('') });

export const parentAttendanceQuerySchema = z.object({
  studentId: idSchema,
  month: monthSchema.optional(),
});

/**
 * 1-dars yo'qlamasini tasdiqlash (TZ U38): faqat istisnolar — qolganlari eshik ma'lumotidan standart natija bilan. Bir
 * o'quvchi bir marta.
 */
export const rollCallConfirmSchema = z
  .object({
    classId: idSchema,
    marks: z.array(z.object({ studentId: idSchema, mark: z.enum(ROLL_CALL_MARKS) })).max(200).default([]),
  })
  .refine((v) => new Set(v.marks.map((m) => m.studentId)).size === v.marks.length, { path: ['marks'], message: msg.required });

/** Maktab davomat sozlamasi (TZ U40, Q02): «kelmadi» rejimi va yo'qlama oynasi (15–30 daqiqa). */
export const attendanceSettingsSchema = z
  .object({
    absenceMode: z.enum(['AUTO', 'SHADOW', 'ROLLCALL']),
    rollCallWindowMinutes: z.number().int().min(ROLL_CALL_WINDOW.min).max(ROLL_CALL_WINDOW.max),
  })
  .strict();
