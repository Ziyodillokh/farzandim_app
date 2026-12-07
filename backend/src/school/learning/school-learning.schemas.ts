// Topshiriq kirish sxemasi: katalog materiali (test / audiokitob) YOKI yozma vazifa.
// Yozma vazifa: `materialId = 'written'` (yoki `materialKind = 'WRITTEN'`), sarlavha majburiy.

import { SchoolSubjectKey } from '@prisma/client';
import { z } from 'zod';
import { isoDateSchema, msg, optionalText } from '../common/school-zod';

export const WRITTEN_KIND = 'WRITTEN';
export const WRITTEN_MATERIAL_ID = 'written';
export const MAX_TITLE = 120;
export const MIN_ESTIMATED_MINUTES = 1;
export const MAX_ESTIMATED_MINUTES = 240;

const OUT_OF_RANGE = 'errors.form.outOfRange';

export const assignmentInputSchema = z
  .object({
    materialKind: z.string().optional(),
    materialId: z.string().min(1, msg.required).max(80).optional(),
    title: z.string().trim().max(MAX_TITLE, msg.tooLong).optional(),
    estimatedMinutes: z
      .number({ error: OUT_OF_RANGE })
      .int(OUT_OF_RANGE)
      .min(MIN_ESTIMATED_MINUTES, OUT_OF_RANGE)
      .max(MAX_ESTIMATED_MINUTES, OUT_OF_RANGE)
      .optional(),
    classIds: z.array(z.string().min(1)).min(1, msg.atLeastOne).max(60),
    /** Berilmasa — shu fanning keyingi darsi, u bo'lmasa keyingi o'quv kuni (TZ U20). */
    dueDate: isoDateSchema.optional(),
    note: optionalText(300),
    /** Fan (TZ U20): o'qituvchi ilovasida dars yuklamasidan. */
    subjectKey: z.enum(SchoolSubjectKey, { error: msg.required }).optional(),
  })
  .superRefine((v, ctx) => {
    const written = v.materialKind === WRITTEN_KIND || v.materialId === WRITTEN_MATERIAL_ID;
    if (!written) {
      if (!v.materialId) ctx.addIssue({ code: 'custom', path: ['materialId'], message: msg.required });
      return;
    }
    if (v.materialId && v.materialId !== WRITTEN_MATERIAL_ID) {
      ctx.addIssue({ code: 'custom', path: ['materialId'], message: msg.required });
    }
    if (!v.title) ctx.addIssue({ code: 'custom', path: ['title'], message: msg.required });
  });

export type AssignmentInput = z.output<typeof assignmentInputSchema>;

export const isWrittenInput = (v: AssignmentInput) => v.materialKind === WRITTEN_KIND || v.materialId === WRITTEN_MATERIAL_ID;

/** Ketayotgan xodimning topshiriqlarini boshqa o'qituvchiga o'tkazish (TZ P03). */
export const assignmentTransferSchema = z
  .object({
    fromStaffId: z.string({ error: msg.required }).trim().min(1, msg.required),
    toStaffId: z.string({ error: msg.required }).trim().min(1, msg.required),
  })
  .refine((v) => v.fromStaffId !== v.toStaffId, { path: ['toStaffId'], message: 'errors.form.transferSame' });

/** O'z topshirig'ini tahrirlash (TZ U21): faqat berilgan maydonlar o'zgaradi. */
export const assignmentPatchSchema = z
  .object({
    title: z.string().trim().min(1, msg.required).max(MAX_TITLE, msg.tooLong).optional(),
    note: z.string().trim().max(300, msg.tooLong).optional(),
    dueDate: isoDateSchema.optional(),
    estimatedMinutes: z.number({ error: OUT_OF_RANGE }).int(OUT_OF_RANGE).min(MIN_ESTIMATED_MINUTES, OUT_OF_RANGE).max(MAX_ESTIMATED_MINUTES, OUT_OF_RANGE).nullable().optional(),
  })
  .strict();

/** «Mening topshiriqlarim» (TZ U21): `page` 1 dan, `pendingReview` — tekshirilmagan ishi borlari. */
export const myAssignmentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pendingReview: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
});
