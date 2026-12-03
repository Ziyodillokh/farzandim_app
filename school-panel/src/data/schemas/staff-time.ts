import { z } from 'zod';

import { normalizeReaderUid } from './cards';
import { hhmmSchema, msg } from './common';

/** Xodimlar davomati (backend `attendance/cards.schemas.ts` — xodimlar bo'limi bilan bir xil). */
export const STAFF_EXCUSES = ['SICK', 'VACATION', 'TRIP', 'OTHER'] as const;

export const staffCardAssignSchema = z
  .object({
    staffId: z.string().min(1, msg.required),
    uid: z.string().trim().max(64, msg.tooLong).optional(),
    url: z.string().trim().max(1024, msg.tooLong).optional(),
  })
  .refine((d) => Boolean(d.url) || (d.uid ? normalizeReaderUid(d.uid) !== null : false), { message: msg.cardUid, path: ['uid'] });

const noteSchema = z.string().trim().max(200, msg.tooLong).optional();

/** Qo'lda tuzatish: TIMES — kelgan/ketgan vaqt; EXCUSED — sababli kun; CLEAR — yozuvni o'chirish. */
export const staffDayCorrectSchema = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('TIMES'), inAt: hhmmSchema, outAt: hhmmSchema.optional(), note: noteSchema }),
    z.object({ kind: z.literal('EXCUSED'), excuse: z.enum(STAFF_EXCUSES), note: noteSchema }),
    z.object({ kind: z.literal('CLEAR') }),
  ])
  .superRefine((d, ctx) => {
    if (d.kind === 'TIMES' && d.outAt && d.outAt <= d.inAt) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['outAt'], message: msg.endBeforeStart });
  });

export type StaffCardAssignInput = z.input<typeof staffCardAssignSchema>;
export type StaffDayCorrectInput = z.input<typeof staffDayCorrectSchema>;
