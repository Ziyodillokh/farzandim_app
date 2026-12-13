// O'qituvchining o'zi haqidagi yo'llar (`/api/school/me/*`) kirish sxemalari. Xabarlar — panel i18n kalitlari.

import { z } from 'zod';
import { isDayKey } from '../../common/time/tashkent';
import { isoDateSchema, msg } from '../common/school-zod';

export const DATA_ISSUE_KINDS = ['LESSON_MISSING', 'ASSIGNMENT_WITHOUT_LESSONS', 'OTHER'] as const;
export type DataIssueKind = (typeof DATA_ISSUE_KINDS)[number];

export const MAX_ISSUE_NOTE = 280;

/** `SchoolStaffNotification.kind` — o'qituvchining ma'lumot xatosi haqidagi xabari (direktor, admin lentasida). */
export const TEACHER_DATA_ISSUE_KIND = 'TEACHER_DATA_ISSUE';

/** Sinfga bog'liq xatolar — `classId` majburiy. */
const CLASS_ISSUES: readonly DataIssueKind[] = ['LESSON_MISSING', 'ASSIGNMENT_WITHOUT_LESSONS'];

/**
 * «Administratsiyaga xabar» (TZ U11): `LESSON_MISSING` — «Darsim jadvalda yo'q», `ASSIGNMENT_WITHOUT_LESSONS` — dars
 * yuklamasi bor, jadvalda darsi yo'q (ikkalasi sinf bilan), `OTHER` — boshqa xato (izoh bilan, sinf ixtiyoriy).
 */
export const dataIssueInputSchema = z
  .object({
    kind: z.enum(DATA_ISSUE_KINDS, { error: msg.required }),
    classId: z.string().trim().min(1, msg.required).max(64, msg.tooLong).optional(),
    note: z
      .string()
      .trim()
      .max(MAX_ISSUE_NOTE, msg.tooLong)
      .optional()
      .transform((v) => (v ? v : undefined)),
  })
  .refine((v) => v.kind !== 'OTHER' || v.note !== undefined, { message: msg.required, path: ['note'] })
  .refine((v) => !CLASS_ISSUES.includes(v.kind) || v.classId !== undefined, { message: msg.required, path: ['classId'] });

export type DataIssueInput = z.output<typeof dataIssueInputSchema>;

/** «Hafta» (`GET /school/me/week?date=`): haftaning istalgan kuni (haqiqiy kalendar sanasi); yo'q — bugun (Toshkent). */
export const meWeekQuerySchema = z.object({
  date: isoDateSchema.refine(isDayKey, 'errors.form.invalidDate').optional(),
});
