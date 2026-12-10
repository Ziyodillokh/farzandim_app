// Rahbar hisobotlari davri (TZ U61): hafta (ISO dushanba–yakshanba), kalendar oyi yoki chorak. Chorak — maktabning
// o'quv choragi (`School.quarters`), sana choraklar orasida (ta'til) bo'lsa yoki choraklar kiritilmagan bo'lsa — kalendar
// chorak. Solishtirish uchun — oldingi teng davr (o'tgan hafta, o'tgan oy, oldingi chorak). Sof funksiya: sanalar
// «YYYY-MM-DD» (Toshkent kuni).

import { addDays, DayKey, isoWeekday } from '../../common/time/tashkent';

export const LEADER_PERIODS = ['WEEK', 'MONTH', 'QUARTER'] as const;
export type LeaderPeriodKind = (typeof LEADER_PERIODS)[number];

export interface LeaderPeriod {
  period: LeaderPeriodKind;
  first: DayKey;
  last: DayKey;
  /** O'quv choragi raqami (maktab choragidan olinganda). */
  quarterNo?: number;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

interface SchoolQuarter {
  no: number;
  start: DayKey;
  end: DayKey;
}

function monthEnd(year: number, month: number): DayKey {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
}

/** `School.quarters` (JSON) ning yaroqli yozuvlari; buzuqlari e'tiborsiz. */
function validQuarters(quarters: unknown): SchoolQuarter[] {
  if (!Array.isArray(quarters)) return [];
  return quarters.flatMap((q: unknown) => {
    if (!q || typeof q !== 'object') return [];
    const { no, start, end } = q as Record<string, unknown>;
    if (typeof no !== 'number' || typeof start !== 'string' || typeof end !== 'string') return [];
    if (!DAY.test(start) || !DAY.test(end) || start > end) return [];
    return [{ no, start, end }];
  });
}

/** Sanani o'z ichiga olgan o'quv choragi. */
function schoolQuarter(quarters: unknown, day: DayKey): SchoolQuarter | null {
  return validQuarters(quarters).find((q) => q.start <= day && day <= q.end) ?? null;
}

export function leaderPeriod(period: LeaderPeriodKind, day: DayKey, quarters: unknown): LeaderPeriod {
  const [year = 2026, month = 1] = day.split('-').map(Number);
  if (period === 'WEEK') {
    const first = addDays(day, 1 - isoWeekday(day));
    return { period, first, last: addDays(first, 6) };
  }
  if (period === 'MONTH') {
    return { period, first: `${day.slice(0, 7)}-01`, last: monthEnd(year, month) };
  }
  const own = schoolQuarter(quarters, day);
  if (own) return { period, first: own.start, last: own.end, quarterNo: own.no };
  const startMonth = Math.floor((month - 1) / 3) * 3 + 1;
  return { period, first: `${year}-${String(startMonth).padStart(2, '0')}-01`, last: monthEnd(year, startMonth + 2) };
}

/**
 * Oldingi teng davr: o'tgan hafta, o'tgan kalendar oyi; o'quv choragi — undan oldingi o'quv choragi (yo'q bo'lsa —
 * `null`: yozgi ta'tildan oldingi yil bilan solishtirilmaydi), kalendar chorak — oldingi kalendar chorak.
 */
export function previousLeaderPeriod(current: LeaderPeriod, quarters: unknown): LeaderPeriod | null {
  const dayBefore = addDays(current.first, -1);
  if (current.period !== 'QUARTER') return leaderPeriod(current.period, dayBefore, null);
  if (current.quarterNo === undefined) return leaderPeriod('QUARTER', dayBefore, null);
  const earlier = validQuarters(quarters)
    .filter((q) => q.end < current.first)
    .sort((a, b) => (a.end < b.end ? 1 : -1))[0];
  return earlier ? { period: 'QUARTER', first: earlier.start, last: earlier.end, quarterNo: earlier.no } : null;
}
