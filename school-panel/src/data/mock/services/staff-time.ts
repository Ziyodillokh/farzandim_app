import type {
  AssignedStaffCard,
  IsoDate,
  MyStaffMonth,
  Staff,
  StaffCard,
  StaffDayBoard,
  StaffDayCorrection,
  StaffDayItem,
  StaffDayState,
  StaffDayView,
  StaffMonth,
  StaffMonthRow,
  UnknownCardTap,
} from '@/data/contracts';
import { ServiceError } from '@/data/contracts';
import { cardBlockSchema, normalizeReaderUid, type CardBlockInput } from '@/data/schemas/cards';
import { isCalendarDate } from '@/data/schemas/common';
import { staffCardAssignSchema, staffDayCorrectSchema, type StaffCardAssignInput } from '@/data/schemas/staff-time';
import { parseOrThrow } from '@/data/schemas/validate';
import { hhmmToMinutes, minutesToHhmm } from '@/lib/utils';
import { dateRange, isoWeekday } from '../calendar';
import { assertChipFree, isChipBound, nextCardNumber } from '../card-ids';
import { clockMinute, clockNow, clockToday } from '../clock';
import { type Actor, assertCan, currentActor, latency, newId, writeAudit } from '../context';
import { getTables, transact } from '../db';
import { dayState, expectedArrival, leadMinutes, nextTap, shiftsForStaff, summarizeMonth, syncStaffDays, toDayView, trackedSince } from '../staff-time';
import type { MockStaffCard, MockStaffDay, Tables } from '../tables';

/**
 * Xodimlar davomati (demo): backend `staff-cards.service.ts` / `staff-days.service.ts` bilan bir xil qoidalar.
 * Ko'rish — `staffTime.view`; kartalar va tuzatish — `staffTime.manage`; o'z oyi — har bir xodim.
 */
const REPLACED_REASON = 'REPLACED';

const STAFF_TAP_COOLDOWN_MS = 60_000;

function cardView(t: Tables, card: MockStaffCard): StaffCard {
  const staff = t.staff.find((s) => s.id === card.staffId);
  return { ...card, staffName: staff?.fullName ?? '—', position: staff?.position ?? '', role: staff?.role ?? 'TEACHER' };
}

function findCard(t: Tables, id: string): MockStaffCard {
  const card = t.staffCards.find((c) => c.id === id);
  if (!card) throw new ServiceError('NOT_FOUND', id);
  return card;
}

function monthKey(month: string | undefined): string {
  return month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : clockToday().slice(0, 7);
}

function monthBounds(month: string): { first: IsoDate; last: IsoDate } {
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y ?? 1970, m ?? 1, 0)).getUTCDate();
  return { first: `${month}-01`, last: `${month}-${String(lastDay).padStart(2, '0')}` };
}

function monthRow(t: Tables, staff: Staff, first: IsoDate, last: IsoDate, dates: readonly IsoDate[], today: IsoDate): StaffMonthRow {
  const since = trackedSince(t, staff.id);
  const workdays = since ? dates.filter((d) => d >= since && expectedArrival(d, shiftsForStaff(staff, t), t.holidays, 0) !== null) : [];
  const mine = new Map(t.staffDays.filter((d) => d.staffId === staff.id && d.date >= first && d.date <= last).map((d) => [d.date, d]));
  return {
    staffId: staff.id,
    fullName: staff.fullName,
    position: staff.position,
    role: staff.role,
    workdays,
    days: Object.fromEntries([...mine].map(([d, day]) => [d, toDayView(day)])),
    totals: summarizeMonth(mine, workdays, today),
  };
}

function monthView(t: Tables, month: string | undefined, only?: string): StaffMonth {
  const key = monthKey(month);
  const today = clockToday();
  const { first, last } = monthBounds(key);
  const dates = dateRange(first, last);
  const holidays = new Set(t.holidays.map((h) => h.date));
  const withDays = new Set(t.staffDays.filter((d) => d.date >= first && d.date <= last).map((d) => d.staffId));
  const staff = t.staff
    .filter((s) => (only ? s.id === only : s.active || withDays.has(s.id)))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uz'));
  return {
    month: key,
    today,
    dates: dates.map((d) => ({ date: d, weekday: isoWeekday(d), holiday: holidays.has(d) })),
    rows: staff.map((s) => monthRow(t, s, first, last, dates, today)),
  };
}

/**
 * Kartani berish (backend `StaffCardsService.issue`): chip band — rad; faol karta «almashtirildi»; xodimga
 * bosmaxona raqami ajratilgan bo'lsa — o'sha raqam (chop etilgan karta) va partiya yozuvi o'chiriladi.
 */
export function issueStaffCard(t: Tables, actor: Actor, staff: Staff, uid: string, reservationId?: string): AssignedStaffCard {
  assertChipFree(t, uid);
  const reservations = t.staffCardReservations ?? [];
  const reservation = reservations.find((r) => r.staffId === staff.id && (!reservationId || r.id === reservationId));
  if (reservationId && !reservation) throw new ServiceError('NOT_FOUND', reservationId);
  if (reservation) t.staffCardReservations = reservations.filter((r) => r.id !== reservation.id);
  const now = clockNow().toISOString();
  const previous = t.staffCards.find((c) => c.staffId === staff.id && c.status === 'ACTIVE');
  if (previous) Object.assign(previous, { status: 'BLOCKED', blockedAt: now, blockedReason: REPLACED_REASON });
  const number = reservation?.number ?? nextCardNumber(t);
  const card: MockStaffCard = { id: newId('scard'), number, uid, kind: 'UID', status: 'ACTIVE', staffId: staff.id, issuedAt: now, lastTapAt: null, blockedAt: null, blockedReason: null };
  t.staffCards.push(card);
  writeAudit(t, actor, 'STAFF', 'staffCard.assign', `Xodim kartasi ${number} biriktirildi: ${staff.fullName}`, card.id, null, card, { number, name: staff.fullName });
  return { ...cardView(t, card), replacedNumber: previous?.number ?? null };
}

/** Kiosk: xodim kartasi tegildi (backend `StaffDaysService.tap`). 1 daqiqa ichida qayta — NONE. */
export function staffCardTap(t: Tables, staff: Staff, now: Date, today: IsoDate, minute: number): { result: 'IN' | 'OUT' | 'NONE'; day: MockStaffDay | null } {
  const existing = t.staffDays.find((d) => d.staffId === staff.id && d.date === today) ?? null;
  const cooling = t.cardTaps.some(
    (tap) => tap.holderStaffId === staff.id && (tap.result === 'IN' || tap.result === 'OUT') && now.getTime() - Date.parse(tap.tappedAt) < STAFF_TAP_COOLDOWN_MS,
  );
  if (cooling) return { result: 'NONE', day: existing };
  const expected = existing?.inAt ? null : expectedArrival(today, shiftsForStaff(staff, t), t.holidays, leadMinutes(t));
  const { result, patch } = nextTap(existing, minutesToHhmm(Math.floor(minute)), expected);
  if (existing) {
    Object.assign(existing, patch, existing.inAt ? {} : { source: 'CARD' });
    return { result, day: existing };
  }
  const day: MockStaffDay = {
    id: newId('sday'),
    staffId: staff.id,
    date: today,
    status: patch.status ?? 'PRESENT',
    inAt: patch.inAt ?? null,
    outAt: null,
    lastInAt: patch.lastInAt ?? null,
    lateMinutes: patch.lateMinutes ?? 0,
    source: 'CARD',
    excuse: null,
    note: null,
    updatedById: null,
  };
  t.staffDays.push(day);
  return { result, day };
}

function boardFor(t: Tables, target: IsoDate, today: IsoDate, nowMinute: number): StaffDayBoard {
  const lead = leadMinutes(t);
  const items: StaffDayItem[] = t.staff
    .filter((s) => s.active)
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uz'))
    .map((s) => {
      const day = t.staffDays.find((d) => d.staffId === s.id && d.date === target);
      const expected = expectedArrival(target, shiftsForStaff(s, t), t.holidays, lead);
      const card = t.staffCards.find((c) => c.staffId === s.id && c.status === 'ACTIVE');
      return {
        staffId: s.id,
        fullName: s.fullName,
        position: s.position,
        role: s.role,
        portrait: s.portrait ?? null,
        card: card ? { number: card.number, status: card.status } : null,
        expectedAt: expected === null ? null : minutesToHhmm(expected),
        state: dayState(day, expected, target, today, nowMinute, trackedSince(t, s.id)),
        day: day ? toDayView(day) : null,
      };
    });
  const count = (state: StaffDayState) => items.filter((i) => i.state === state).length;
  return {
    date: target,
    today,
    leadMinutes: lead,
    summary: {
      total: items.length,
      present: count('IN') + count('LEFT'),
      late: items.filter((i) => i.day?.status === 'LATE').length,
      inside: count('IN'),
      left: count('LEFT'),
      excused: count('EXCUSED'),
      absent: count('ABSENT'),
      waiting: count('WAITING'),
      off: count('OFF'),
      noCard: count('NO_CARD'),
    },
    items,
  };
}

/** «Kioskda tegizilgan tanilmagan kartalar» oynasi va ro'yxat chegarasi (backend `RECENT_UNKNOWN_*`). */
const UNKNOWN_WINDOW_MS = 24 * 3_600_000;
const UNKNOWN_LIMIT = 20;

export const staffTimeService = {
  async cards(): Promise<StaffCard[]> {
    await latency();
    assertCan(currentActor(), 'staffTime.view');
    const t = getTables();
    const order = { ACTIVE: 0, LOST: 1, BLOCKED: 2 } as const;
    return t.staffCards
      .map((c) => cardView(t, c))
      .sort((a, b) => order[a.status] - order[b.status] || b.issuedAt.localeCompare(a.issuedAt) || a.number.localeCompare(b.number));
  },

  /** Kioskda yaqinda tegizilgan, hali biriktirilmagan kartalar (backend `recentUnknown`), eng yangisi birinchi. */
  async unknownTaps(): Promise<UnknownCardTap[]> {
    await latency();
    assertCan(currentActor(), 'staffTime.manage');
    const t = getTables();
    const since = clockNow().getTime() - UNKNOWN_WINDOW_MS;
    const recent = t.cardTaps
      .filter((tap) => tap.result === 'UNKNOWN' && tap.uid && Date.parse(tap.tappedAt) >= since)
      .sort((a, b) => b.tappedAt.localeCompare(a.tappedAt));
    const byUid = new Map<string, UnknownCardTap>();
    for (const tap of recent) {
      const uid = tap.uid as string;
      const seen = byUid.get(uid);
      byUid.set(uid, seen ? { ...seen, taps: seen.taps + 1 } : { uid, lastTappedAt: tap.tappedAt, taps: 1 });
    }
    return [...byUid.values()].filter((entry) => !isChipBound(t, entry.uid)).slice(0, UNKNOWN_LIMIT);
  },

  /** Kartani xodimga berish: xodimning faol kartasi «almashtirildi» deb bloklanadi. */
  async assignCard(input: StaffCardAssignInput): Promise<AssignedStaffCard> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staffTime.manage');
    const data = parseOrThrow(staffCardAssignSchema, input);
    const uid = data.uid ? normalizeReaderUid(data.uid) : null;
    if (!uid) throw new ServiceError('VALIDATION', 'uid: errors.form.invalidCardUid');
    return transact((t) => {
      const staff = t.staff.find((s) => s.id === data.staffId && s.active);
      if (!staff) throw new ServiceError('NOT_FOUND', data.staffId);
      return issueStaffCard(t, actor, staff, uid);
    });
  },

  async blockCard(id: string, input: CardBlockInput): Promise<StaffCard> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staffTime.manage');
    const { reason, note } = parseOrThrow(cardBlockSchema, input);
    return transact((t) => {
      const card = findCard(t, id);
      if (card.status === 'ACTIVE') {
        Object.assign(card, { status: reason, blockedAt: clockNow().toISOString(), blockedReason: note || reason });
        const view = cardView(t, card);
        writeAudit(t, actor, 'STAFF', 'staffCard.block', `Xodim kartasi ${card.number} bloklandi: ${view.staffName}`, card.id, null, null, { number: card.number, name: view.staffName, reason });
      }
      return cardView(t, card);
    });
  },

  async unblockCard(id: string): Promise<StaffCard> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staffTime.manage');
    return transact((t) => {
      const card = findCard(t, id);
      if (card.status === 'ACTIVE') return cardView(t, card);
      if (t.staffCards.some((c) => c.staffId === card.staffId && c.status === 'ACTIVE')) {
        throw new ServiceError('CONFLICT', 'staff has active card', 'CARD_STAFF_HAS_ACTIVE');
      }
      Object.assign(card, { status: 'ACTIVE', blockedAt: null, blockedReason: null });
      const view = cardView(t, card);
      writeAudit(t, actor, 'STAFF', 'staffCard.unblock', `Xodim kartasi ${card.number} qayta faollashtirildi: ${view.staffName}`, card.id, null, null, { number: card.number, name: view.staffName });
      return view;
    });
  },

  async removeCard(id: string): Promise<void> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staffTime.manage');
    transact((t) => {
      const card = findCard(t, id);
      const view = cardView(t, card);
      t.staffCards = t.staffCards.filter((c) => c.id !== card.id);
      writeAudit(t, actor, 'STAFF', 'staffCard.remove', `Xodim kartasi ${card.number} o'chirildi: ${view.staffName}`, card.id, null, null, { number: card.number, name: view.staffName });
    });
  },

  /** Kunlik holat (standart — bugun). Demo simulyatori shu yerda bugungacha yuradi. */
  async day(date?: IsoDate): Promise<StaffDayBoard> {
    await latency(80, 160);
    assertCan(currentActor(), 'staffTime.view');
    const today = clockToday();
    const nowMinute = clockMinute();
    return transact((t) => {
      syncStaffDays(t, today, nowMinute);
      return boardFor(t, date ?? today, today, nowMinute);
    });
  },

  async month(month?: string): Promise<StaffMonth> {
    await latency(80, 160);
    assertCan(currentActor(), 'staffTime.view');
    return transact((t) => {
      syncStaffDays(t, clockToday(), clockMinute());
      return monthView(t, month);
    });
  },

  /** Xodimning o'z oyi — ruxsat talab qilinmaydi (faqat o'zi). */
  async mine(month?: string): Promise<MyStaffMonth> {
    await latency();
    const actor = currentActor();
    return transact((t) => {
      syncStaffDays(t, clockToday(), clockMinute());
      const view = monthView(t, month, actor.staffId);
      return { month: view.month, today: view.today, dates: view.dates, row: view.rows[0] ?? null };
    });
  },

  /** Qo'lda tuzatish: vaqtlar, sababli kun yoki o'chirish. Bugundan keyingi kun — yo'q. */
  async correct(staffId: string, date: IsoDate, input: StaffDayCorrection): Promise<StaffDayView | null> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staffTime.manage');
    if (!isCalendarDate(date) || date > clockToday()) throw new ServiceError('VALIDATION', 'date: errors.form.invalidDate');
    const data = parseOrThrow(staffDayCorrectSchema, input);
    return transact((t) => correctDay(t, actor, staffId, date, data));
  },
};

function correctDay(t: Tables, actor: Actor, staffId: string, date: IsoDate, data: StaffDayCorrection): StaffDayView | null {
  const staff = t.staff.find((s) => s.id === staffId);
  if (!staff) throw new ServiceError('NOT_FOUND', staffId);
  const before = t.staffDays.find((d) => d.staffId === staffId && d.date === date);
  const beforeView = before ? toDayView(before) : null;
  let saved: MockStaffDay | null = null;
  let detail = "yozuv o'chirildi";
  if (data.kind === 'CLEAR') {
    t.staffDays = t.staffDays.filter((d) => d !== before);
  } else {
    const fields =
      data.kind === 'EXCUSED'
        ? { status: 'EXCUSED' as const, inAt: null, outAt: null, lastInAt: null, lateMinutes: 0, excuse: data.excuse, note: data.note ?? null }
        : timesFields(t, staff, date, data);
    const next: MockStaffDay = { ...(before ?? { id: newId('sday'), staffId, date }), ...fields, source: 'MANUAL', updatedById: actor.staffId };
    t.staffDays = before ? t.staffDays.map((d) => (d === before ? next : d)) : [...t.staffDays, next];
    saved = next;
    detail = data.kind === 'EXCUSED' ? `sababli (${data.excuse})` : `${data.inAt}${data.outAt ? `–${data.outAt}` : ''}`;
  }
  writeAudit(t, actor, 'STAFF', 'staffTime.correct', `Xodim davomati tuzatildi: ${staff.fullName}, ${date} — ${detail}`, staff.id, beforeView, saved ? toDayView(saved) : null, {
    name: staff.fullName,
    date,
    kind: data.kind,
  });
  return saved ? toDayView(saved) : null;
}

function timesFields(t: Tables, staff: Staff, date: IsoDate, data: { inAt: string; outAt?: string; note?: string }) {
  const expected = expectedArrival(date, shiftsForStaff(staff, t), t.holidays, leadMinutes(t));
  const lateMinutes = expected === null ? 0 : Math.max(0, hhmmToMinutes(data.inAt) - expected);
  return {
    status: lateMinutes > 0 ? ('LATE' as const) : ('PRESENT' as const),
    inAt: data.inAt,
    lastInAt: data.inAt,
    outAt: data.outAt ?? null,
    lateMinutes,
    excuse: null,
    note: data.note ?? null,
  };
}
