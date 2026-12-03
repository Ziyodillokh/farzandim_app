// Xodim ish vaqti — sof qoidalar (panel `data/mock/staff-time.ts` bilan bir xil):
// kutilgan kelish (smena boshi − lead), karta tegishi (keldi / ketdi / qaytdi),
// ichkaridami, ishlangan vaqt va oylik tabel yakuni. Vaqtlar — Toshkent «HH:MM».

import { SchoolStaffDayStatus } from '@prisma/client';
import { hhmmToMinutes, isSchoolDay } from './attendance-time';

/** Sababli kun turlari: kasallik, ta'til, xizmat safari, boshqa. */
export const STAFF_EXCUSES = ['SICK', 'VACATION', 'TRIP', 'OTHER'] as const;
export type StaffExcuse = (typeof STAFF_EXCUSES)[number];

export interface StaffDayTimes {
  status: SchoolStaffDayStatus;
  inAt: string | null;
  outAt: string | null;
  lastInAt: string | null;
  lateMinutes: number;
}

/**
 * Kutilgan kelish daqiqasi: o'sha kuni ishlaydigan smenalardan eng ertasining boshi − `leadMinutes`.
 * Xodimning smenalari — sinflari smenalari (sinfi yo'q bo'lsa maktabning hamma smenasi). Dam olish
 * kuni yoki bayram — null (kechikish hisoblanmaydi).
 */
export function expectedArrival(
  date: string,
  shifts: ReadonlyArray<{ start: string; weekdays: number[] }>,
  holidays: ReadonlySet<string>,
  leadMinutes: number,
): number | null {
  const starts = shifts.filter((s) => isSchoolDay(date, s, holidays)).map((s) => hhmmToMinutes(s.start));
  if (starts.length === 0) return null;
  return Math.max(0, Math.min(...starts) - leadMinutes);
}

/** Ichkaridami: oxirgi kirish oxirgi chiqishdan keyin. */
export function isInside(day: { lastInAt: string | null; outAt: string | null }): boolean {
  if (!day.lastInAt) return false;
  if (!day.outAt) return true;
  return hhmmToMinutes(day.lastInAt) > hhmmToMinutes(day.outAt);
}

/** Birinchi kirishdan oxirgi chiqishgacha (daqiqa); hali ichkarida yoki chiqmagan — null. */
export function workedMinutes(day: { inAt: string | null; outAt: string | null; lastInAt: string | null }): number | null {
  if (!day.inAt || !day.outAt || isInside(day)) return null;
  return Math.max(0, hhmmToMinutes(day.outAt) - hhmmToMinutes(day.inAt));
}

export type StaffTapPatch = Partial<StaffDayTimes> & { excuse?: null };

/**
 * Karta tegishi: kunning birinchi kirishi — «keldi» (kechikish shu yerda bir marta hisoblanadi; sababli
 * kun bo'lsa ham — xodim keldi); keyin ichkarida — «ketdi», tashqarida — «qaytdi».
 */
export function nextTap(day: StaffDayTimes | null, hhmm: string, expected: number | null): { result: 'IN' | 'OUT'; patch: StaffTapPatch } {
  if (!day?.inAt) {
    const lateMinutes = expected === null ? 0 : Math.max(0, hhmmToMinutes(hhmm) - expected);
    const patch: StaffTapPatch = { status: lateMinutes > 0 ? 'LATE' : 'PRESENT', inAt: hhmm, lastInAt: hhmm, outAt: null, lateMinutes };
    return { result: 'IN', patch: day?.status === 'EXCUSED' ? { ...patch, excuse: null } : patch };
  }
  return isInside(day) ? { result: 'OUT', patch: { outAt: hhmm } } : { result: 'IN', patch: { lastInAt: hhmm } };
}

export interface StaffMonthTotals {
  present: number;
  late: number;
  lateMinutes: number;
  excused: number;
  absent: number;
  workedMinutes: number;
}

/**
 * Oylik tabel yakuni. «Kelmadi» — faqat bugungacha (bugun kirmaydi: kun hali tugamagan) bo'lgan ish
 * kunlarida yozuvi yo'q kunlar. Ishlangan vaqt — chiqishi qayd etilgan kunlar bo'yicha.
 */
export function summarizeMonth(days: ReadonlyMap<string, StaffDayTimes>, workdays: readonly string[], today: string): StaffMonthTotals {
  const totals: StaffMonthTotals = { present: 0, late: 0, lateMinutes: 0, excused: 0, absent: 0, workedMinutes: 0 };
  for (const day of days.values()) {
    if (day.status === 'EXCUSED') {
      totals.excused += 1;
      continue;
    }
    totals.present += 1;
    if (day.status === 'LATE') totals.late += 1;
    totals.lateMinutes += day.lateMinutes;
    totals.workedMinutes += workedMinutes(day) ?? 0;
  }
  totals.absent = workdays.filter((d) => d < today && !days.has(d)).length;
  return totals;
}
