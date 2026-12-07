// Rahbar hisobotlari davri (TZ U61): hafta (ISO dushanba–yakshanba), kalendar oyi yoki chorak. Chorak — maktabning
// o'quv choragi (`School.quarters`), sana choraklar orasida (ta'til) bo'lsa yoki choraklar kiritilmagan bo'lsa — kalendar
// chorak. Sof funksiya: sanalar «YYYY-MM-DD» (Toshkent kuni).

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

function monthEnd(year: number, month: number): DayKey {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
}

/** `School.quarters` (JSON) dan sanani o'z ichiga olgan chorak; buzuq yozuvlar e'tiborsiz. */
function schoolQuarter(quarters: unknown, day: DayKey): { no: number; start: DayKey; end: DayKey } | null {
  if (!Array.isArray(quarters)) return null;
  for (const q of quarters) {
    if (!q || typeof q !== 'object') continue;
    const { no, start, end } = q as Record<string, unknown>;
    if (typeof no !== 'number' || typeof start !== 'string' || typeof end !== 'string') continue;
    if (!DAY.test(start) || !DAY.test(end) || start > end) continue;
    if (start <= day && day <= end) return { no, start, end };
  }
  return null;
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
