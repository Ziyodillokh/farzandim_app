// «Parvoz Ustoz» ilovasi (MOBILE sessiya) uchun davomat qoidalari (TZ P21, U30): telefonda tuzatish faqat bugun va
// oldingi 3 o'quv kuni uchun; undan eskisi — faqat panelda (xatoni kechiktirib tuzatish ko'rib chiqiladigan joyda).

import { addDays } from '../../common/time/tashkent';
import { isSchoolDay } from './attendance-time';

/** Telefondan tuzatish mumkin bo'lgan o'tgan o'quv kunlari soni (bugundan tashqari). */
export const MOBILE_CORRECTION_SCHOOL_DAYS = 3;

/** Uzun ta'tilda ham cheksiz qidirmaslik uchun: shundan uzoqqa qaralmaydi. */
const MAX_LOOKBACK_DAYS = 31;

/**
 * Telefondan tuzatiladigan eng eski sana: bugundan oldingi `MOBILE_CORRECTION_SCHOOL_DAYS`-o'quv kuni (sinf smenasi
 * kunlari, bayramlarsiz). O'quv kuni kam topilsa — eng eskisi topilgani; birortasi ham bo'lmasa — faqat bugun.
 */
export function mobileCorrectionFloor(
  today: string,
  shift: { weekdays: number[] } | null | undefined,
  holidays: ReadonlySet<string>,
): string {
  let floor = today;
  let found = 0;
  for (let back = 1; back <= MAX_LOOKBACK_DAYS && found < MOBILE_CORRECTION_SCHOOL_DAYS; back += 1) {
    const day = addDays(today, -back);
    if (!isSchoolDay(day, shift, holidays)) continue;
    floor = day;
    found += 1;
  }
  return floor;
}

/** Bayramlar so'rovi oralig'i boshi — `mobileCorrectionFloor` bundan uzoqqa qaramaydi. */
export function mobileWindowStart(today: string): string {
  return addDays(today, -MAX_LOOKBACK_DAYS);
}
