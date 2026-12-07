// Sokin soatlar (TZ U41): maktab siyosati — panelda sozlanadi (`settings.manage`). Standart: dushanba–shanba 19:00–07:30,
// butun yakshanba va har bir `SchoolHoliday` kuni. O'qituvchi faqat O'Z sokin vaqtini QO'SHA oladi (maktabnikini qisqartira
// olmaydi) yoki shaxsan rozilik beradi — shunda sokin vaqtda ham faqat SHOSHILINCH (NOW) pushlar keladi. Ota-ona sokin
// vaqtda ham yoza oladi — bu faqat pushga taalluqli.

import { z } from 'zod';
import { isoWeekday, tashkentDay } from '../../common/time/tashkent';
import { hhmmSchema, msg } from '../common/school-zod';
import { hhmmToMinutes, tashkentMinute } from '../school-mode/school-mode-time';

export interface NotifyPolicy {
  quietFrom: string;
  quietTo: string;
  quietSunday: boolean;
  quietHolidays: boolean;
}

export interface NotifyPrefs {
  quietFrom?: string;
  quietTo?: string;
  urgentDuringQuiet?: boolean;
}

/** Maktab sozlamani hech o'zgartirmagan bo'lsa (bazada qator yo'q). */
export const DEFAULT_NOTIFY_POLICY: Readonly<NotifyPolicy> = Object.freeze({
  quietFrom: '19:00',
  quietTo: '07:30',
  quietSunday: true,
  quietHolidays: true,
});

const SUNDAY = 7;

export const notifyPolicyInputSchema = z
  .object({ quietFrom: hhmmSchema, quietTo: hhmmSchema, quietSunday: z.boolean(), quietHolidays: z.boolean() })
  .strict()
  .refine((v) => v.quietFrom !== v.quietTo, { message: msg.time, path: ['quietTo'] });

export const notifyPrefsInputSchema = z
  .object({ quietFrom: hhmmSchema.optional(), quietTo: hhmmSchema.optional(), urgentDuringQuiet: z.boolean().optional() })
  .strict()
  .refine((v) => (v.quietFrom === undefined) === (v.quietTo === undefined), { message: msg.required, path: ['quietTo'] })
  .refine((v) => v.quietFrom === undefined || v.quietFrom !== v.quietTo, { message: msg.time, path: ['quietTo'] });

/** Bazadagi JSON (`SchoolStaff.notifyPrefs`) → sozlama; buzilgan yoki eski shakl — bo'sh (maktab siyosati amal qiladi). */
export function parsePrefs(raw: unknown): NotifyPrefs {
  const parsed = notifyPrefsInputSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : {};
}

/** Kun ichidagi daqiqa `from`–`to` oralig'ida (tun yarmidan o'tishi mumkin): `from` — sokin, `to` — endi emas. */
function inWindow(minute: number, from: string, to: string): boolean {
  const start = hhmmToMinutes(from);
  const end = hhmmToMinutes(to);
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}

/** Hozir sokin vaqtmi: maktab oynasi, yakshanba, bayram yoki o'qituvchining o'z oynasi (faqat qo'shiladi). */
export function isQuiet(policy: NotifyPolicy, prefs: NotifyPrefs, day: string, minute: number, isHoliday: boolean): boolean {
  if (policy.quietSunday && isoWeekday(day) === SUNDAY) return true;
  if (policy.quietHolidays && isHoliday) return true;
  if (inWindow(minute, policy.quietFrom, policy.quietTo)) return true;
  return prefs.quietFrom !== undefined && prefs.quietTo !== undefined && inWindow(minute, prefs.quietFrom, prefs.quietTo);
}

const MINUTE_MS = 60_000;
/** Sokin vaqt tugashini shuncha oldinga qidiradi (bayramlar ketma-ket kelsa ham yetadi). */
const MAX_SCAN_MINUTES = 8 * 24 * 60;

/**
 * Sokin vaqt tugaydigan birinchi daqiqa (`from` sokin bo'lsa): «ko'rildi» belgisi ota-onaga shundan ko'rinadi (TZ U17).
 * Bir hafta ichida sokin bo'lmagan daqiqa topilmasa — `null`.
 */
export function quietEndAfter(policy: NotifyPolicy, prefs: NotifyPrefs, from: Date, isHoliday: (day: string) => boolean): Date | null {
  const start = Math.floor(from.getTime() / MINUTE_MS) * MINUTE_MS;
  for (let step = 0; step <= MAX_SCAN_MINUTES; step++) {
    const at = new Date(start + step * MINUTE_MS);
    const day = tashkentDay(at);
    if (!isQuiet(policy, prefs, day, tashkentMinute(at), isHoliday(day))) return at;
  }
  return null;
}
