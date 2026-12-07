import { z } from 'zod';
import { hhmmSchema, isoDateSchema, msg, requiredText } from './common';

export const schoolProfileSchema = z.object({
  name: requiredText(100),
  shortName: requiredText(12),
  city: requiredText(40),
  address: z.string().trim().max(120, msg.tooLong).default(''),
  phone: z.string().trim().max(24, msg.tooLong).default(''),
  academicYear: requiredText(12),
  lateAfterMinutes: z.coerce.number().int().min(0).max(60),
  /** Xodim smena boshlanishidan shuncha daqiqa oldin kelishi kerak. */
  staffArrivalLeadMinutes: z.coerce.number().int().min(0).max(120).optional(),
  /** 1–4-sinflarda ilovadan uy ishi (P20c); berilmasa — saqlangan qiymat o'zgarmaydi. */
  primaryHomework: z.boolean().optional(),
});

/** Faqat «1–4-sinflarda ilovadan uy ishi» (P20c) — `PUT /school/info` ga shu yagona maydon bilan (profil o'zgarmaydi). */
export const primaryHomeworkSchema = z.object({ primaryHomework: z.boolean() }).strict();

export const holidayInputSchema = z.object({ date: isoDateSchema, name: requiredText(60) });

/** Maktab hududi radiusi (m): GPS bino ichida 20–50 m adashadi — kichikroq hudud ishonchsiz. */
export const ZONE_RADIUS_MIN_M = 50;
export const ZONE_RADIUS_MAX_M = 1000;
export const ZONE_RADIUS_DEFAULT_M = 100;

/** Maktab hududi (backend bilan bir xil). */
export const schoolZoneSchema = z.object({
  latitude: z.coerce.number({ invalid_type_error: msg.coordinates }).min(-90, msg.coordinates).max(90, msg.coordinates),
  longitude: z.coerce.number({ invalid_type_error: msg.coordinates }).min(-180, msg.coordinates).max(180, msg.coordinates),
  radiusM: z.coerce
    .number({ invalid_type_error: msg.radius })
    .int(msg.radius)
    .min(ZONE_RADIUS_MIN_M, msg.radius)
    .max(ZONE_RADIUS_MAX_M, msg.radius),
});

export type SchoolProfileInput = z.input<typeof schoolProfileSchema>;
export type HolidayInput = z.input<typeof holidayInputSchema>;
export type SchoolZoneInput = z.input<typeof schoolZoneSchema>;

/** Sokin soatlar (backend `notifyPolicyInputSchema`): HH:MM, boshlanish ≠ tugash (tun yarmidan o'tishi mumkin). */
export const notifyPolicySchema = z
  .object({ quietFrom: hhmmSchema, quietTo: hhmmSchema, quietSunday: z.boolean(), quietHolidays: z.boolean() })
  .refine((v) => v.quietFrom !== v.quietTo, { message: msg.time, path: ['quietTo'] });

export type NotifyPolicyInput = z.input<typeof notifyPolicySchema>;
