// Panel sxemalari (school-panel/src/data/schemas/school-mode.ts) — forma va
// API bir xil qoidada tekshiriladi. Modulga xos xabarlar `schoolMode.validation.*`.

import { z } from 'zod';
import { hhmmSchema, listQuerySchema, msg, requiredText } from '../common/school-zod';
import { hhmmToMinutes } from './school-mode-time';

export const smMsg = {
  overlap: 'schoolMode.validation.overlap',
  edgeLesson: 'schoolMode.validation.edgeLesson',
  untilPast: 'schoolMode.validation.untilPast',
  untilTooFar: 'schoolMode.validation.untilTooFar',
  alreadyActive: 'schoolMode.validation.alreadyActive',
  emergencySchoolActive: 'schoolMode.validation.emergencySchoolActive',
  appExists: 'schoolMode.validation.appExists',
  zoneMissing: 'schoolMode.validation.zoneMissing',
} as const;

export const BLOCKABLE_CATEGORIES = ['GAME', 'SOCIAL', 'VIDEO'] as const;
export const APP_CATEGORIES = ['GAME', 'SOCIAL', 'VIDEO', 'EDU', 'OTHER'] as const;
export const MAX_PERIODS = 24;
export const MAX_ALLOWED_APPS = 100;

export const policyPatchSchema = z.object({
  blockedCategories: z.array(z.enum(BLOCKABLE_CATEGORIES)).min(1, msg.atLeastOne).optional(),
  relaxDuringBreaks: z.boolean().optional(),
  enabled: z.boolean().optional(),
  shiftIds: z.array(z.string().min(1)).optional(),
  /** Faqat maktab hududida bloklash (maktab hududi belgilangan bo'lishi shart). */
  zoneRequired: z.boolean().optional(),
  /** Bola maktabga kirganini qayd etgan zahoti (karta, QR, kiosk) bloklash. */
  blockFromArrival: z.boolean().optional(),
});

export const allowedAppSchema = z.object({
  name: requiredText(40),
  category: z.enum(APP_CATEGORIES, { error: msg.required }),
});

const bellPeriodInputSchema = z
  .object({ start: hhmmSchema, end: hhmmSchema, kind: z.enum(['LESSON', 'BREAK']) })
  .refine((p) => hhmmToMinutes(p.end) > hhmmToMinutes(p.start), { message: msg.endBeforeStart, path: ['end'] });

/** Davrlar: vaqt bo'yicha o'sib boradi, ustma-ust tushmaydi, dars bilan boshlanib dars bilan tugaydi. */
export const shiftUpdateSchema = z
  .object({
    weekdays: z
      .array(z.number().int().min(1).max(7))
      .min(1, msg.atLeastOne)
      .refine((days) => new Set(days).size === days.length, msg.atLeastOne),
    periods: z.array(bellPeriodInputSchema).min(1, msg.atLeastOne).max(MAX_PERIODS, msg.tooLong),
  })
  .superRefine((value, ctx) => {
    const { periods } = value;
    for (let i = 1; i < periods.length; i++) {
      const prev = periods[i - 1];
      const cur = periods[i];
      if (prev && cur && hhmmToMinutes(cur.start) < hhmmToMinutes(prev.end)) {
        ctx.addIssue({ code: 'custom', message: smMsg.overlap, path: ['periods', i, 'start'] });
        return;
      }
    }
    const first = periods[0];
    const last = periods[periods.length - 1];
    if ((first && first.kind !== 'LESSON') || (last && last.kind !== 'LESSON')) {
      ctx.addIssue({ code: 'custom', message: smMsg.edgeLesson, path: ['periods'] });
    }
  });

/** `until` — ISO sana-vaqt yoki bugungi "HH:MM" (Toshkent vaqti). */
export const exceptionInputSchema = z.object({
  studentId: z.string({ error: msg.required }).min(1, msg.required),
  until: z
    .string({ error: msg.required })
    .trim()
    .min(1, msg.required)
    .refine((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v) || !Number.isNaN(Date.parse(v)), msg.time),
  reason: requiredText(300),
});

/** Favqulodda bilan birga ota-onalarga ketadigan matn (ilovada — «Bolalar xavfsiz joyda»). */
export const EMERGENCY_PARENT_MESSAGE_MAX = 300;

export const emergencyInputSchema = z
  .object({
    scope: z.enum(['SCHOOL', 'CLASS']),
    classIds: z.array(z.string().min(1)).default([]),
    reason: requiredText(300),
    /** Ixtiyoriy: yoqilgach ta'sir doirasidagi ota-onalarga shoshilinch e'lon. */
    parentMessage: requiredText(EMERGENCY_PARENT_MESSAGE_MAX).optional(),
  })
  .refine((v) => v.scope === 'SCHOOL' || v.classIds.length > 0, { message: msg.atLeastOne, path: ['classIds'] });

export const remindInputSchema = z.array(z.string().min(1)).min(1, msg.atLeastOne).max(1000, msg.tooLong);

const deviceStatus = z.enum(['APPLIED', 'NO_PERMISSION', 'NO_PHONE', 'OFFLINE']);

export const deviceFilterSchema = listQuerySchema.extend({
  classId: z.string().min(1).optional(),
  status: deviceStatus.optional(),
  os: z.enum(['IOS', 'ANDROID', 'NONE']).optional(),
});

export const exceptionFilterSchema = z.object({
  status: z.enum(['ACTIVE', 'SCHEDULED', 'EXPIRED', 'REVOKED', 'ALL']).optional(),
  search: z.string().trim().max(100).optional(),
});

export type PolicyPatch = z.output<typeof policyPatchSchema>;
