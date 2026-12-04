// «Parvoz Ustoz» sessiya muddati (TZ U05): 30 kunlik sirpanuvchi muddat, lekin o'quv yili oxiri — 31-avgust (Toshkent)
// — dan oshmaydi. Har refresh muddatni uzaytiradi; 31-avgustdan keyin sessiya tugaydi va ilova qayta ulanadi.

import { TASHKENT_OFFSET_MS, tashkentDay } from '../../common/time/tashkent';

const DAY_MS = 24 * 60 * 60 * 1000;
export const MOBILE_SESSION_TTL_MS = 30 * DAY_MS;
/** Refresh so'rovidagi vaqt server vaqtidan shuncha farq qilishi mumkin; ko'prog'ida — 401 CLOCK_SKEW (`serverTime` bilan). */
export const REFRESH_CLOCK_SKEW_MS = 5 * 60_000;
/** Nonce shuncha vaqt eslab qolinadi: vaqt oynasi (±5 daqiqa) ichidagi takror albatta topiladi. */
export const REFRESH_NONCE_RETENTION_MS = 3 * REFRESH_CLOCK_SKEW_MS;
const AUGUST = 7;
const SEPTEMBER = 9;
const SESSION_ID = /^[0-9a-f-]{36}$/i;

/** Refresh token `<sessionId>.<sir>` dan sessiya identifikatori (buzuq bo'lsa — `null`). */
export function sessionIdOf(refreshToken: unknown): string | null {
  if (typeof refreshToken !== 'string') return null;
  const sessionId = refreshToken.split('.')[0] ?? '';
  return SESSION_ID.test(sessionId) ? sessionId.toLowerCase() : null;
}

/** O'quv yili oxiri: joriy o'quv yilining 31-avgusti, 23:59:59.999 Toshkent vaqti (sentyabrdan — keyingi yilniki). */
export function schoolYearEnd(now: Date): Date {
  const [year, month] = tashkentDay(now).split('-').map(Number);
  const endYear = month >= SEPTEMBER ? year + 1 : year;
  return new Date(Date.UTC(endYear, AUGUST, 31, 23, 59, 59, 999) - TASHKENT_OFFSET_MS);
}

/** Yangi muddat: hozirdan 30 kun, lekin o'quv yili oxiridan keyin emas. */
export function slidingExpiry(now: Date, absoluteExpiresAt: Date): Date {
  return new Date(Math.min(now.getTime() + MOBILE_SESSION_TTL_MS, absoluteExpiresAt.getTime()));
}
