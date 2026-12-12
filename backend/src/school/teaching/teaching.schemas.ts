// «Dars yuklamasi» kirish sxemalari (TZ P14/P15). Xabarlar — panel i18n kalitlari (`errors.form.*`).

import { SchoolSubjectKey } from '@prisma/client';
import { z } from 'zod';
import { isDayKey } from '../../common/time/tashkent';
import { isoDateSchema, msg } from '../common/school-zod';

/** Guruh nomi («1-guruh») chegarasi. */
export const MAX_GROUP_NAME = 40;
/** `active` — tugamaganlar (bugungi va kelgusi, bekor qilinganlarsiz); `all` — tugaganlari ham. */
export const TEACHING_STATUSES = ['active', 'all'] as const;

export const teachingMsg = {
  /** Yuklama faqat faol fan o'qituvchisi yoki sinf rahbariga beriladi. */
  staff: 'errors.form.teachingStaff',
} as const;

const idSchema = z.string({ error: msg.required }).trim().min(1, msg.required).max(64, msg.tooLong);
const optionalIdSchema = z.string().trim().min(1, msg.required).max(64, msg.tooLong).optional();

/** Haqiqiy kalendar sanasi (YYYY-MM-DD): «2026-02-31» — rad. */
const daySchema = isoDateSchema.refine(isDayKey, msg.date);

const subjectSchema = z.enum(SchoolSubjectKey, { error: msg.required });

/** Guruh nomi: bo'sh / bo'shliq — `null` (butun sinf). */
const groupNameSchema = z
  .string()
  .trim()
  .max(MAX_GROUP_NAME, msg.tooLong)
  .nullable()
  .transform((v) => v || null);

export const teachingListQuerySchema = z.object({
  classId: optionalIdSchema,
  staffId: optionalIdSchema,
  status: z.enum(TEACHING_STATUSES, { error: msg.required }).default('active'),
});

/** Maktabning o'z fani faqat «Boshqa» (`OTHER`) fan bilan birga: lug'atdagi fan + maktab fani — ziddiyat. */
const customNeedsOther = (d: { subject?: SchoolSubjectKey | null; customSubjectId?: string | null }) =>
  typeof d.customSubjectId !== 'string' || d.subject === undefined || d.subject === SchoolSubjectKey.OTHER;

export const teachingCreateSchema = z
  .object({
    staffId: idSchema,
    classId: idSchema,
    subject: subjectSchema,
    /** Maktabning o'z fani (`/school/custom-subjects`); berilsa — `subject` faqat `OTHER`. */
    customSubjectId: optionalIdSchema,
    groupName: groupNameSchema.optional().transform((v) => v ?? null),
    /** Bo'sh — bugun (Toshkent). */
    startsOn: daySchema.optional(),
  })
  .refine(customNeedsOther, { path: ['customSubjectId'], error: msg.required });

/** Faqat yuborilgan maydonlar o'zgaradi; `endsOn: null` — tugash sanasini olib tashlash. */
export const teachingPatchSchema = z
  .object({
    /** `null` — fanni yana «belgilanmagan» holatga qaytarish. */
    subject: subjectSchema.nullable().optional(),
    /**
     * Maktabning o'z fani: id — fan `OTHER` bo'ladi (`subject` yuborilmasa ham); `null` — maktab fanini olib tashlash
     * (fan `OTHER` qolsa — oddiy «Boshqa»). Lug'atdagi fan tanlansa, maktab fani o'zi olib tashlanadi.
     */
    customSubjectId: z.string().trim().min(1, msg.required).max(64, msg.tooLong).nullable().optional(),
    groupName: groupNameSchema.optional(),
    /** Boshlanishdan oldin ham bo'lishi mumkin — yuklama bekor qilingan (hech qachon faol bo'lmagan). */
    endsOn: daySchema.nullable().optional(),
    /** «Yakunlash»: tugash sanasi — server kuni bo'yicha kecha (Toshkent); brauzer soatiga bog'liq emas. `endsOn` dan ustun. */
    end: z.literal(true).optional(),
  })
  .refine(customNeedsOther, { path: ['customSubjectId'], error: msg.required });

export type TeachingListQuery = z.output<typeof teachingListQuerySchema>;
export type TeachingCreateInput = z.output<typeof teachingCreateSchema>;
export type TeachingPatchInput = z.output<typeof teachingPatchSchema>;
