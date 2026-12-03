/**
 * Xodim ish vaqti (demo): backend `attendance/staff-time.ts` bilan bir xil qoidalar va demo simulyatori —
 * kartasi bor xodimlar har ish kuni ertalab keladi (ko'pchiligi vaqtida, ba'zilari kech, kamdan-kam
 * kelmaydi yoki kasal), kechqurun ketadi. Natija deterministik (xodim + sana xeshi).
 */
import type { Holiday, IsoDate, Shift, Staff, StaffDayState, StaffDayStatus, StaffDayView, StaffExcuse, StaffMonthTotals } from '@/data/contracts';
import { hhmmToMinutes, minutesToHhmm } from '@/lib/utils';
import { unitHash } from '@/lib/rng';
import { addDays, dateRange, isSchoolDay } from './calendar';
import type { MockStaffDay, Tables } from './tables';

export const DEFAULT_STAFF_LEAD_MINUTES = 15;
/** Demo tarixi: birinchi ochilishda shuncha kun orqaga (oylik tabel bo'sh ko'rinmasin). */
const HISTORY_DAYS = 45;

type Times = { status: StaffDayStatus; inAt: string | null; outAt: string | null; lastInAt: string | null; lateMinutes: number };

export function expectedArrival(date: IsoDate, shifts: readonly Shift[], holidays: readonly Holiday[], leadMinutes: number): number | null {
  const starts = shifts.filter((s) => isSchoolDay(date, s, holidays)).map((s) => hhmmToMinutes(s.start));
  if (starts.length === 0) return null;
  return Math.max(0, Math.min(...starts) - leadMinutes);
}

export function isInside(day: { lastInAt: string | null; outAt: string | null }): boolean {
  if (!day.lastInAt) return false;
  if (!day.outAt) return true;
  return hhmmToMinutes(day.lastInAt) > hhmmToMinutes(day.outAt);
}

export function workedMinutes(day: { inAt: string | null; outAt: string | null; lastInAt: string | null }): number | null {
  if (!day.inAt || !day.outAt || isInside(day)) return null;
  return Math.max(0, hhmmToMinutes(day.outAt) - hhmmToMinutes(day.inAt));
}

export type StaffTapPatch = Partial<Times> & { excuse?: null };

export function nextTap(day: Times | null, hhmm: string, expected: number | null): { result: 'IN' | 'OUT'; patch: StaffTapPatch } {
  if (!day?.inAt) {
    const lateMinutes = expected === null ? 0 : Math.max(0, hhmmToMinutes(hhmm) - expected);
    const patch: StaffTapPatch = { status: lateMinutes > 0 ? 'LATE' : 'PRESENT', inAt: hhmm, lastInAt: hhmm, outAt: null, lateMinutes };
    return { result: 'IN', patch: day?.status === 'EXCUSED' ? { ...patch, excuse: null } : patch };
  }
  return isInside(day) ? { result: 'OUT', patch: { outAt: hhmm } } : { result: 'IN', patch: { lastInAt: hhmm } };
}

export function summarizeMonth(days: ReadonlyMap<IsoDate, Times>, workdays: readonly IsoDate[], today: IsoDate): StaffMonthTotals {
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

export function dayState(
  day: Times | undefined,
  expected: number | null,
  date: IsoDate,
  today: IsoDate,
  nowMinute: number,
  trackedSince: IsoDate | null,
): StaffDayState {
  if (day?.status === 'EXCUSED') return 'EXCUSED';
  if (day?.inAt) return isInside(day) ? 'IN' : 'LEFT';
  if (expected === null) return 'OFF';
  if (!trackedSince || date < trackedSince) return 'NO_CARD';
  if (date < today || (date === today && nowMinute > expected)) return 'ABSENT';
  return 'WAITING';
}

export function toDayView(day: MockStaffDay): StaffDayView {
  return {
    date: day.date,
    status: day.status,
    inAt: day.inAt,
    outAt: day.outAt,
    inside: isInside(day),
    lateMinutes: day.lateMinutes,
    workedMinutes: workedMinutes(day),
    source: day.source,
    excuse: day.excuse,
    note: day.note,
  };
}

/** Xodim smenalari: sinflarining smenalari; sinfi yo'q — maktabning hamma smenasi. */
export function shiftsForStaff(staff: Pick<Staff, 'classIds'>, t: Pick<Tables, 'classes' | 'shifts'>): Shift[] {
  const ids = new Set(staff.classIds.map((id) => t.classes.find((c) => c.id === id)?.shiftId).filter((v): v is string => Boolean(v)));
  const own = t.shifts.filter((s) => ids.has(s.id));
  return own.length > 0 ? own : t.shifts;
}

/** Xodim birinchi kartasini olgan kun (backend kabi) — shundan boshlab «kelmadi» hisoblanadi. */
export function trackedSince(t: Pick<Tables, 'staffCards'>, staffId: string): IsoDate | null {
  const days = t.staffCards.filter((c) => c.staffId === staffId).map((c) => c.issuedAt.slice(0, 10));
  return days.length > 0 ? days.reduce((a, b) => (b < a ? b : a)) : null;
}

export function leadMinutes(t: Pick<Tables, 'school'>): number {
  return t.school.staffArrivalLeadMinutes ?? DEFAULT_STAFF_LEAD_MINUTES;
}

type Plan = { kind: 'ABSENT' } | { kind: 'EXCUSED'; excuse: StaffExcuse } | { kind: 'PRESENT'; inAt: number; outAt: number };

/** Demo: xodim shu kuni qachon keladi va ketadi (deterministik). */
function planDay(staffId: string, date: IsoDate, expected: number): Plan {
  const r = unitHash('staff-day', staffId, date);
  if (r < 0.03) return { kind: 'ABSENT' };
  if (r < 0.06) return { kind: 'EXCUSED', excuse: r < 0.05 ? 'SICK' : 'TRIP' };
  const inAt = r < 0.16 ? expected + 1 + Math.floor(unitHash('late', staffId, date) * 25) : expected - 5 - Math.floor(unitHash('early', staffId, date) * 30);
  const outAt = expected + 15 + 8 * 60 - 20 + Math.floor(unitHash('out', staffId, date) * 60);
  return { kind: 'PRESENT', inAt, outAt };
}

/**
 * Demo simulyatori: oxirgi sinxronlashdan bugungacha kartasi bor faol xodimlarning kunlari. O'tgan kunlar —
 * to'liq; bugun — hozirgacha (kelganlar kirdi, ketish vaqti o'tganlar chiqdi). Qo'lda yozilganiga tegilmaydi.
 */
export function syncStaffDays(t: Tables, today: IsoDate, nowMinute: number): void {
  const from = t.staffSim?.date ?? addDays(today, -HISTORY_DAYS);
  if (from > today) return;
  const lead = leadMinutes(t);
  const withCard = new Set(t.staffCards.filter((c) => c.status === 'ACTIVE').map((c) => c.staffId));
  const byKey = new Map(t.staffDays.map((d) => [`${d.staffId}|${d.date}`, d]));
  for (const date of dateRange(from, today)) {
    for (const staff of t.staff) {
      if (!staff.active || !withCard.has(staff.id)) continue;
      const expected = expectedArrival(date, shiftsForStaff(staff, t), t.holidays, lead);
      if (expected === null) continue;
      const plan = planDay(staff.id, date, expected);
      const key = `${staff.id}|${date}`;
      const existing = byKey.get(key);
      if (plan.kind === 'ABSENT') continue;
      if (plan.kind === 'EXCUSED') {
        if (!existing) addDay(t, byKey, key, { staffId: staff.id, date, status: 'EXCUSED', inAt: null, outAt: null, lastInAt: null, lateMinutes: 0, excuse: plan.excuse });
        continue;
      }
      const isToday = date === today;
      if (!existing && (!isToday || plan.inAt <= nowMinute)) {
        const inAt = minutesToHhmm(plan.inAt);
        const left = !isToday || plan.outAt <= nowMinute;
        const lateMinutes = Math.max(0, plan.inAt - expected);
        addDay(t, byKey, key, { staffId: staff.id, date, status: lateMinutes > 0 ? 'LATE' : 'PRESENT', inAt, lastInAt: inAt, outAt: left ? minutesToHhmm(plan.outAt) : null, lateMinutes, excuse: null });
      } else if (existing && isToday && existing.source === 'CARD' && existing.inAt && !existing.outAt && plan.outAt <= nowMinute) {
        existing.outAt = minutesToHhmm(plan.outAt);
      }
    }
  }
  t.staffSim = { date: today };
}

function addDay(
  t: Tables,
  byKey: Map<string, MockStaffDay>,
  key: string,
  fields: Pick<MockStaffDay, 'staffId' | 'date' | 'status' | 'inAt' | 'outAt' | 'lastInAt' | 'lateMinutes' | 'excuse'>,
): void {
  const day: MockStaffDay = { id: `sd-${key}`, ...fields, source: fields.status === 'EXCUSED' ? 'MANUAL' : 'CARD', note: null, updatedById: null };
  t.staffDays.push(day);
  byKey.set(key, day);
}
