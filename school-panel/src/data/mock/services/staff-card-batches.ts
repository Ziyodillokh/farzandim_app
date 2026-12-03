import type { AssignedStaffCard, CardImportResult, CardImportSummary, StaffCardReservation } from '@/data/contracts';
import { ServiceError } from '@/data/contracts';
import { cardBindSchema, cardImportSchema, normalizeCardUid, normalizeReaderUid, type CardBindInput, type CardImportInput } from '@/data/schemas/cards';
import { parseOrThrow } from '@/data/schemas/validate';
import { nextCardNumber } from '../card-ids';
import { clockNow } from '../clock';
import { type Actor, assertCan, currentActor, latency, newId, writeAudit } from '../context';
import { getTables, transact } from '../db';
import type { MockStaffCardReservation, Tables } from '../tables';
import { issueStaffCard } from './staff-time';

/**
 * Xodim kartasi partiyasi (demo): backend `staff-card-reservations.service.ts` bilan bir xil qoidalar —
 * raqam berish, bosmaxona navbati va rasmlari, ketma-ket biriktirish, ta'minotchi fayli. Ruxsat — `staffTime.manage`.
 */
function view(t: Tables, r: MockStaffCardReservation): StaffCardReservation {
  const staff = t.staff.find((s) => s.id === r.staffId);
  return {
    id: r.id,
    number: r.number,
    staffId: r.staffId,
    staffName: staff?.fullName ?? '—',
    position: staff?.position ?? '',
    role: staff?.role ?? 'TEACHER',
    hasPhoto: Boolean(staff?.photo),
    createdAt: r.createdAt,
  };
}

function listOf(t: Tables): StaffCardReservation[] {
  return (t.staffCardReservations ?? []).map((r) => view(t, r)).sort((a, b) => a.staffName.localeCompare(b.staffName, 'uz'));
}

function activeStaff(t: Tables, r: MockStaffCardReservation) {
  const staff = t.staff.find((s) => s.id === r.staffId);
  if (!staff || !staff.active) throw new ServiceError('CONFLICT', 'staff inactive', 'STAFF_INACTIVE');
  return staff;
}

function importRow(t: Tables, actor: Actor, number: string, rawUid: string): CardImportResult {
  const uid = normalizeCardUid(rawUid);
  if (!uid) return { number, ok: false, code: 'INVALID_UID' };
  const reservation = (t.staffCardReservations ?? []).find((r) => r.number === number);
  if (!reservation) return { number, ok: false, code: 'RESERVATION_NOT_FOUND' };
  try {
    issueStaffCard(t, actor, activeStaff(t, reservation), uid, reservation.id);
    return { number, ok: true, code: null };
  } catch (error) {
    return { number, ok: false, code: error instanceof ServiceError ? (error.detail ?? 'ERROR') : 'ERROR' };
  }
}

export const staffCardBatchService = {
  async list(): Promise<StaffCardReservation[]> {
    await latency();
    assertCan(currentActor(), 'staffTime.manage');
    return listOf(getTables());
  },

  /** Tanlangan faol xodimlardan kartasi va raqami yo'qlariga raqam ajratish. */
  async reserve(staffIds: string[]): Promise<{ created: number; items: StaffCardReservation[] }> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staffTime.manage');
    if (staffIds.length === 0) throw new ServiceError('VALIDATION', 'staffIds: errors.form.required');
    return transact((t) => {
      const reserved = new Set((t.staffCardReservations ?? []).map((r) => r.staffId));
      const withCard = new Set(t.staffCards.filter((c) => c.status === 'ACTIVE').map((c) => c.staffId));
      const wanted = new Set(staffIds);
      const staff = t.staff.filter((s) => wanted.has(s.id) && s.active && !reserved.has(s.id) && !withCard.has(s.id));
      const createdAt = clockNow().toISOString();
      for (const s of staff) {
        t.staffCardReservations = [...(t.staffCardReservations ?? []), { id: newId('sres'), number: nextCardNumber(t), staffId: s.id, createdAt }];
      }
      if (staff.length > 0) {
        writeAudit(t, actor, 'STAFF', 'staffCard.reserve', `${staff.length} ta xodimga karta raqami ajratildi`, null, null, null, { count: staff.length });
      }
      return { created: staff.length, items: listOf(t) };
    });
  },

  async cancel(id: string): Promise<void> {
    await latency();
    assertCan(currentActor(), 'staffTime.manage');
    transact((t) => {
      const list = t.staffCardReservations ?? [];
      if (!list.some((r) => r.id === id)) throw new ServiceError('NOT_FOUND', id);
      t.staffCardReservations = list.filter((r) => r.id !== id);
    });
  },

  /** Ketma-ket biriktirish: chop etilgan kartaning chipi shu raqamga bog'lanadi. */
  async bind(id: string, input: CardBindInput): Promise<AssignedStaffCard> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staffTime.manage');
    const data = parseOrThrow(cardBindSchema, input);
    const uid = data.uid ? normalizeReaderUid(data.uid) : null;
    if (!uid) throw new ServiceError('VALIDATION', 'uid: errors.form.invalidCardUid');
    return transact((t) => {
      const reservation = (t.staffCardReservations ?? []).find((r) => r.id === id);
      if (!reservation) throw new ServiceError('NOT_FOUND', id);
      return issueStaffCard(t, actor, activeStaff(t, reservation), uid, reservation.id);
    });
  },

  /** Ta'minotchi fayli (raqam ↔ UID): har qator alohida, natija qatorma-qator. */
  async importBindings(input: CardImportInput): Promise<CardImportSummary> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staffTime.manage');
    const { rows } = parseOrThrow(cardImportSchema, input);
    return transact((t) => {
      const results = rows.map((row) => importRow(t, actor, row.number.replace(/\s/g, ''), row.uid));
      return { bound: results.filter((r) => r.ok).length, results };
    });
  },

  /** Bosmaxona uchun rasmlar: navbatdagi xodimlarning rasmi (karta raqami bilan). */
  async photos(): Promise<Array<{ number: string; photo: string }>> {
    await latency();
    assertCan(currentActor(), 'staffTime.manage');
    const t = getTables();
    return (t.staffCardReservations ?? []).flatMap((r) => {
      const photo = t.staff.find((s) => s.id === r.staffId)?.photo;
      return photo ? [{ number: r.number, photo }] : [];
    });
  },
};
