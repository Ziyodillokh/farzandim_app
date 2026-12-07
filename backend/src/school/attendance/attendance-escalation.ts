// Erta ketish pushining shoshilinchligi (TZ U32, U42): olib ketishgacha ≤ 45 daqiqa qolgan (yoki vaqti o'tgan) so'rov —
// `NOW`, aks holda sinf rahbarining keyingi tanaffusida (`NEXT_BREAK`). Kutilayotgan so'rov chegaraga yetganda bir marta
// `NOW` ga ko'tariladi (eskalatsiya, `AttendanceEscalationCron`).

import { hhmmToMinutes } from './attendance-time';

/** Olib ketishgacha shuncha daqiqa (yoki kamroq) qolsa — shoshilinch. */
export const EARLY_EXIT_NOW_MINUTES = 45;

/** `pickupTime` — so'rovdagi "HH:MM", `nowMinute` — bugungi Toshkent daqiqasi (00:00 dan). */
export function earlyExitUrgency(pickupTime: string, nowMinute: number): 'NOW' | 'NEXT_BREAK' {
  return hhmmToMinutes(pickupTime) - nowMinute <= EARLY_EXIT_NOW_MINUTES ? 'NOW' : 'NEXT_BREAK';
}
