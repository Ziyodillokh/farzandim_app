import { z } from 'zod';

import { SUBJECT_KEYS } from '@/data/contracts';
import { calendarDateSchema, msg } from './common';

/** Dars yuklamasi (backend `teaching-assignments` sxemalari bilan bir xil). */
export const TEACHING_GROUP_MAX = 40;
/** Maktab fani nomi chegarasi (backend `MAX_CUSTOM_SUBJECT`). */
export const CUSTOM_SUBJECT_MIN = 2;
export const CUSTOM_SUBJECT_MAX = 40;

const subjectSchema = z.enum(SUBJECT_KEYS, { required_error: msg.required, invalid_type_error: msg.required });

/** Guruh nomi: bo'sh — butun sinf (`null`). */
const groupNameSchema = z
  .string()
  .trim()
  .max(TEACHING_GROUP_MAX, msg.tooLong)
  .nullish()
  .transform((v) => (v ? v : null));

/** Maktab fani: faqat `subject = OTHER` bilan (backend bilan bir xil qoida). */
const customSubjectIdSchema = z.string().min(1, msg.required);

/** `customSubjectId` bilan fan faqat `OTHER` (yoki yuborilmagan — PATCH da server `OTHER` qiladi, backend bilan bir xil). */
const customNeedsOther = (v: { subject?: string | null; customSubjectId?: string | null }) =>
  !v.customSubjectId || v.subject === undefined || v.subject === 'OTHER';
const customNeedsOtherIssue = { message: msg.required, path: ['customSubjectId'] };

/** Yangi yuklama: o'qituvchi, sinf, fan (lug'atdan yoki maktab fani), ixtiyoriy guruh va boshlanish sanasi (standart — bugun). */
export const teachingCreateSchema = z
  .object({
    staffId: z.string({ required_error: msg.required }).min(1, msg.required),
    classId: z.string({ required_error: msg.required }).min(1, msg.required),
    subject: subjectSchema,
    customSubjectId: customSubjectIdSchema.optional(),
    groupName: groupNameSchema,
    startsOn: calendarDateSchema.optional(),
  })
  .refine(customNeedsOther, customNeedsOtherIssue);

/** Maktab fani nomi: bo'shliqlar yig'iladi; 2–40 belgi. */
export const customSubjectCreateSchema = z.object({
  name: z
    .string({ required_error: msg.required })
    .transform((v) => v.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(1, msg.required).min(CUSTOM_SUBJECT_MIN, msg.tooShort).max(CUSTOM_SUBJECT_MAX, msg.tooLong)),
});

/**
 * Tahrirlash: fan (`null` — belgilanmagan holatga qaytarish), guruh (`null` — butun sinf) yoki tugash sanasi (yakunlash — kecha;
 * `null` — tugash sanasini olib tashlash). Hech narsa o'zgarmasa — qator o'zgarishsiz qaytadi (auditsiz).
 */
export const teachingUpdateSchema = z
  .object({
    subject: subjectSchema.nullable().optional(),
    /** Maktab fani (`subject: 'OTHER'` bilan birga); `null` — maktab fanini olib tashlash. Lug'atdagi fanga o'tilsa server o'zi tozalaydi. */
    customSubjectId: customSubjectIdSchema.nullable().optional(),
    groupName: groupNameSchema.optional(),
    endsOn: calendarDateSchema.nullable().optional(),
    /** «Yakunlash»: tugash sanasini server (Toshkent kuni) hisoblaydi — kecha. `endsOn` dan ustun. */
    end: z.literal(true).optional(),
  })
  .refine(customNeedsOther, customNeedsOtherIssue);

export type TeachingCreateInput = z.input<typeof teachingCreateSchema>;
export type TeachingUpdateInput = z.input<typeof teachingUpdateSchema>;
export type CustomSubjectCreateInput = z.input<typeof customSubjectCreateSchema>;
