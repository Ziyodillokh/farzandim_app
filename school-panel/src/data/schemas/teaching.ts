import { z } from 'zod';

import { SUBJECT_KEYS } from '@/data/contracts';
import { calendarDateSchema, msg } from './common';

/** Dars yuklamasi (backend `teaching-assignments` sxemalari bilan bir xil). */
export const TEACHING_GROUP_MAX = 40;

const subjectSchema = z.enum(SUBJECT_KEYS, { required_error: msg.required, invalid_type_error: msg.required });

/** Guruh nomi: bo'sh — butun sinf (`null`). */
const groupNameSchema = z
  .string()
  .trim()
  .max(TEACHING_GROUP_MAX, msg.tooLong)
  .nullish()
  .transform((v) => (v ? v : null));

/** Yangi yuklama: o'qituvchi, sinf, fan, ixtiyoriy guruh va boshlanish sanasi (standart — bugun). */
export const teachingCreateSchema = z.object({
  staffId: z.string({ required_error: msg.required }).min(1, msg.required),
  classId: z.string({ required_error: msg.required }).min(1, msg.required),
  subject: subjectSchema,
  groupName: groupNameSchema,
  startsOn: calendarDateSchema.optional(),
});

/**
 * Tahrirlash: fan (`null` — belgilanmagan holatga qaytarish), guruh (`null` — butun sinf) yoki tugash sanasi (yakunlash — kecha;
 * `null` — tugash sanasini olib tashlash). Hech narsa o'zgarmasa — qator o'zgarishsiz qaytadi (auditsiz).
 */
export const teachingUpdateSchema = z.object({
  subject: subjectSchema.nullable().optional(),
  groupName: groupNameSchema.optional(),
  endsOn: calendarDateSchema.nullable().optional(),
  /** «Yakunlash»: tugash sanasini server (Toshkent kuni) hisoblaydi — kecha. `endsOn` dan ustun. */
  end: z.literal(true).optional(),
});

export type TeachingCreateInput = z.input<typeof teachingCreateSchema>;
export type TeachingUpdateInput = z.input<typeof teachingUpdateSchema>;
