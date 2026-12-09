// «Sababli» ariza sxemalari (TZ U35). Xabarlar — panel / ilova i18n kalitlari (`maydon: kalit`).

import { z } from 'zod';
import { msg } from '../common/school-zod';
import { dayKeySchema, idSchema } from './attendance.schemas';

/** Prisma `AbsenceNoticeReason`. */
export const ABSENCE_NOTICE_REASONS = ['ILLNESS', 'FAMILY', 'OTHER'] as const;
/** Prisma `AbsenceNoticeStatus`. */
export const ABSENCE_NOTICE_STATUSES = ['PENDING', 'CONFIRMED', 'REJECTED'] as const;

/** Ota-ona izohi (faqat sinf rahbari ko'radi). */
export const ABSENCE_NOTE_MAX = 300;
/** Rad etish sababi (ota-ona tarixida ko'rinadi). */
export const ABSENCE_REJECT_REASON_MAX = 200;

/** Ota-ona: `toDate` berilmasa — bir kun (`fromDate`). Bo'sh izoh saqlanmaydi. */
export const absenceNoticeInputSchema = z.object({
  studentId: idSchema,
  fromDate: dayKeySchema,
  toDate: dayKeySchema.optional(),
  reason: z.enum(ABSENCE_NOTICE_REASONS, { error: msg.required }),
  note: z
    .string()
    .trim()
    .max(ABSENCE_NOTE_MAX, msg.tooLong)
    .optional()
    .transform((v) => (v ? v : null)),
});

/** Sinf rahbari qarori: tasdiq — 1 bosish; rad etish — sabab shart (servisda tekshiriladi). */
export const absenceDecisionSchema = z.object({
  approve: z.boolean({ error: msg.required }),
  rejectReason: z.string().trim().max(ABSENCE_REJECT_REASON_MAX, msg.tooLong).optional(),
});

export const absenceNoticeQuerySchema = z.object({
  status: z.enum(ABSENCE_NOTICE_STATUSES, { error: msg.required }).optional(),
  classId: idSchema.optional(),
});

export const parentAbsenceQuerySchema = z.object({ studentId: idSchema.optional() });
