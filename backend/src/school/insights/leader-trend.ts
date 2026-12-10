// «Maktabda hozir» trendi (TZ U53, dizayn D03 «+1,2%»): bugungi «keldi» ulushi OLDINGI O'QUV KUNINING XUDDI SHU SOATIDAGI
// (Toshkent) ulushi bilan solishtiriladi — kechqurungi yakuniy raqam bilan emas (ertalab doim «pastga» ko'rinardi).
//
// Oldingi kun holati serverning o'z vaqt belgilaridan tiklanadi: yozuv yaratilgan payt (`createdAt` — karta tegishi,
// qo'lda belgilash, yo'qlama yoki «kelmadi» cron'i) va har holat o'zgarishi bilan birga yoziladigan tuzatish
// (`corrections.at`, `from`). Holat tuzatishsiz o'zgarmaydi (karta kirishi, belgilash, erta ketish, «sababli», yo'qlama —
// hammasi tuzatish yozadi), shuning uchun natija — rahbar kecha shu paytda ko'rgan raqam. Keyin (masalan, ertasi kuni)
// tiklangan yozuv o'sha paytda yo'q edi — hisobga kirmaydi.

import { AttendanceStatus } from '@prisma/client';
import { addDays, tashkentDayStart } from '../../common/time/tashkent';
import { isSchoolDay } from '../attendance/attendance-time';
import { addCount, DayCounts, EMPTY_COUNTS } from '../attendance/attendance-view';

/** Oldingi o'quv kuni shu kungacha orqaga qidiriladi (dam olish + qisqa bayram); uzoqroq — trend yo'q. */
export const TREND_LOOKBACK_DAYS = 7;

export interface StatusHistory {
  createdAt: Date;
  status: AttendanceStatus;
  corrections: ReadonlyArray<{ at: Date; from: AttendanceStatus }>;
}

/** [instant] paytidagi holat: yozuv hali yo'q — `null`; keyin tuzatilgan — eng yaqin keyingi tuzatishning `from`i. */
export function statusAt(record: StatusHistory, instant: Date): AttendanceStatus | null {
  const t = instant.getTime();
  if (record.createdAt.getTime() > t) return null;
  const next = record.corrections
    .filter((c) => c.at.getTime() > t)
    .reduce<{ at: Date; from: AttendanceStatus } | null>((best, c) => (best === null || c.at < best.at ? c : best), null);
  return next ? next.from : record.status;
}

/** [studentIds] ning [instant] paytidagi hisoblagichlari (yozuvi yo'q — belgilanmagan). */
export function countsAt(
  studentIds: readonly string[],
  records: ReadonlyMap<string, StatusHistory>,
  instant: Date,
): DayCounts {
  return studentIds.reduce((acc, id) => {
    const record = records.get(id);
    return addCount(acc, record ? statusAt(record, instant) : null);
  }, EMPTY_COUNTS);
}

/** Bugundan oldingi eng yaqin o'quv kuni — berilgan smenalardan kamida bittasida dars bor ([TREND_LOOKBACK_DAYS] ichida). */
export function previousSchoolDay(
  today: string,
  shifts: ReadonlyArray<{ weekdays: number[] }>,
  holidays: ReadonlySet<string>,
): string | null {
  for (let back = 1; back <= TREND_LOOKBACK_DAYS; back += 1) {
    const day = addDays(today, -back);
    if (shifts.some((shift) => isSchoolDay(day, shift, holidays))) return day;
  }
  return null;
}

/** [day] dagi «xuddi hozirgi» lahza: bugun Toshkent kuni boshidan o'tgan vaqt [day] boshiga qo'shiladi. */
export function sameClockOn(day: string, today: string, now: Date): Date {
  return new Date(tashkentDayStart(day).getTime() + (now.getTime() - tashkentDayStart(today).getTime()));
}

/** Kelganlar ulushi (aniq, %): kelgan + kechikkan + erta ketgan / belgilanganlar; hech kim belgilanmagan — `null`. */
function preciseRate(c: DayCounts): number | null {
  const decided = c.total - c.pending;
  return decided > 0 ? ((c.present + c.late + c.leftEarly) / decided) * 100 : null;
}

/** Farq foiz punktida, bir xona aniqlikda (`1.2` → ilovada «+1,2%»); biror kunda hech kim belgilanmagan — `null`. */
export function rateDelta(today: DayCounts, previous: DayCounts): number | null {
  const current = preciseRate(today);
  const before = preciseRate(previous);
  if (current === null || before === null) return null;
  const delta = Math.round((current - before) * 10) / 10;
  return delta === 0 ? 0 : delta;
}
