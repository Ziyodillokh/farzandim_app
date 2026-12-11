// Rahbar «Hisobotlar»i (TZ U61, dizayn D17): o'rtacha davomat oldingi teng davr bilan solishtiriladi — «+1,2%». Foizlar
// 0,1 aniqlikda; farq — shu ikki foizning ayirmasi (foiz punkti), ekrandagi son bilan mos. Sof funksiya.

import { LeaderPeriod } from './leader-period';

/** Davomat yozuvlari: kelganlar (vaqtida, kechikib, erta ketib) va hammasi. */
export interface AttendanceCounts {
  attended: number;
  decided: number;
}

export interface LeaderAttendanceTrend {
  /** Joriy davrning hisoblangan kunlari bo'yicha o'rtacha davomat, 0,1 aniqlikda. */
  rate: number;
  /** Oldingi teng davr; `rate: null` — u davrda davomat yozuvi yo'q. Davrning o'zi yo'q (birinchi o'quv choragi) — null. */
  previous: (LeaderPeriod & { rate: number | null }) | null;
  /** `rate − previous.rate` (foiz punkti, 0,1 aniqlikda); solishtirib bo'lmasa — null. */
  delta: number | null;
}

/** 0,1 aniqlikdagi foiz; yozuv yo'q — null. */
export function rateTenths(counts: AttendanceCounts): number | null {
  return counts.decided > 0 ? Math.round((counts.attended / counts.decided) * 1000) / 10 : null;
}

/** Joriy davrda yozuv yo'q — null (solishtiradigan son yo'q). */
export function attendanceTrend(
  current: AttendanceCounts,
  previous: { period: LeaderPeriod; counts: AttendanceCounts } | null,
): LeaderAttendanceTrend | null {
  const rate = rateTenths(current);
  if (rate === null) return null;
  const previousRate = previous ? rateTenths(previous.counts) : null;
  const delta = previousRate === null ? null : Math.round((rate - previousRate) * 10) / 10;
  return {
    rate,
    previous: previous ? { ...previous.period, rate: previousRate } : null,
    // `-0` → `0` (JSON da farqi yo'q, solishtirishda bor).
    delta: delta === 0 ? 0 : delta,
  };
}
