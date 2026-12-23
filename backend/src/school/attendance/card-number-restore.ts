// Chop etilgan karta raqamlarini tiklash (masalan, server ma'lumoti yo'qolgandan keyin): bosmaxonaga ketgan raqam
// egasiga (o'quvchi yoki xodim) yana partiya yozuvi bo'lib qaytadi. Keyin «Ketma-ket biriktirish» va «Fayldan biriktirish»
// chop etilgan kartani odatdagidek shu raqam bilan bog'laydi — kartalar qayta chop etilmaydi.
// Hammasi yoki hech narsa: bitta qator rad etilsa, hech narsa yozilmaydi va har qatorning sababi qaytadi.
// Egasida aynan shu raqam allaqachon bo'lsa (partiyada yoki faol kartada), qator o'zgarishsiz qoladi: qayta yuborish xavfsiz.
// Raqam berish va biriktirish bilan bitta qulf (`school-card:<maktab>`). Panel (`POST …/reservations/restore`) va
// operator skripti (`scripts/school/restore-card-numbers.ts`) shu mantiqdan foydalanadi.

import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuditEntry } from '../common/school-audit.service';
import { isValidCardNumber } from './card-number';
import { takenCardNumbers } from './cards.service';

type Tx = Prisma.TransactionClient;

export type RestoreOwnerKind = 'STUDENT' | 'STAFF';

/** Qatorni rad etish sababi. */
export type RestoreRejectCode =
  /** 10 xona emas, boshida nol yoki Verhoeff nazorat raqami noto'g'ri. */
  | 'INVALID_NUMBER'
  /** So'rovda bir raqam bir necha marta. */
  | 'DUPLICATE_NUMBER'
  /** So'rovda bir ega bir necha marta. */
  | 'DUPLICATE_OWNER'
  /** Bu maktabda bunday o'quvchi / xodim yo'q. */
  | 'OWNER_NOT_FOUND'
  | 'STUDENT_ARCHIVED'
  | 'STAFF_INACTIVE'
  /** Egasiga boshqa raqam ajratilgan. */
  | 'OWNER_HAS_RESERVATION'
  /** Egasida (boshqa raqamli) faol karta bor. */
  | 'OWNER_HAS_CARD'
  /** Raqam platformada band: o'quvchi / xodim kartasi (har qanday holatda) yoki partiyasi. */
  | 'NUMBER_TAKEN';

export interface RestoreRow {
  ownerId: string;
  number: string;
}

export interface RestoreProblem {
  /** So'rovdagi qator indeksi (0 dan). */
  index: number;
  code: RestoreRejectCode;
}

export interface RestoreOutcome {
  /** Yaratilgan partiya yozuvlari (rad etilganda 0). */
  created: number;
  /** Egasida aynan shu raqam allaqachon bor — o'zgarishsiz qolgan qatorlar indekslari. */
  alreadyRestored: number[];
  /** Bo'sh bo'lmasa — hech narsa yozilmagan. */
  problems: RestoreProblem[];
}

interface OwnerState {
  active: boolean;
  reservation: string | null;
  activeCards: readonly string[];
}

/** Kartadagi raqam bo'shliqlar bilan yozilgan bo'lishi mumkin («12345 67890»). */
const compactNumber = (value: string) => value.replace(/\s/g, '');

function countBy(values: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

/** So'rovning o'zidagi xatolar (bazasiz): raqam to'g'riligi va takrorlar. */
export function requestProblems(rows: readonly RestoreRow[]): RestoreProblem[] {
  const numbers = countBy(rows.map((r) => r.number));
  const owners = countBy(rows.map((r) => r.ownerId));
  return rows.flatMap((row, index) => {
    const codes: RestoreRejectCode[] = [];
    if (!isValidCardNumber(row.number)) codes.push('INVALID_NUMBER');
    if ((numbers.get(row.number) ?? 0) > 1) codes.push('DUPLICATE_NUMBER');
    if ((owners.get(row.ownerId) ?? 0) > 1) codes.push('DUPLICATE_OWNER');
    return codes.map((code) => ({ index, code }));
  });
}

const ownerRelations = {
  cardReservation: { select: { number: true } },
  cards: { where: { status: 'ACTIVE' }, select: { number: true } },
} as const;

type OwnerRecord = { cardReservation: { number: string } | null; cards: ReadonlyArray<{ number: string }> };

const toOwnerState = (owner: OwnerRecord, active: boolean): OwnerState => ({
  active,
  reservation: owner.cardReservation?.number ?? null,
  activeCards: owner.cards.map((c) => c.number),
});

/** Maktabdagi egalar (boshqa maktabniki topilmaydi): faolligi, partiyadagi raqami va faol kartalari. */
async function loadOwners(tx: Tx, kind: RestoreOwnerKind, schoolId: string, ids: readonly string[]): Promise<Map<string, OwnerState>> {
  const where = { schoolId, id: { in: [...ids] } };
  if (kind === 'STUDENT') {
    const students = await tx.schoolStudent.findMany({ where, select: { id: true, archived: true, ...ownerRelations } });
    return new Map(students.map((s) => [s.id, toOwnerState(s, !s.archived)]));
  }
  const staff = await tx.schoolStaff.findMany({ where, select: { id: true, active: true, ...ownerRelations } });
  return new Map(staff.map((s) => [s.id, toOwnerState(s, s.active)]));
}

const isAlreadyRestored = (owner: OwnerState | undefined, number: string) =>
  Boolean(owner?.active && (owner.reservation === number || owner.activeCards.includes(number)));

function ownerCodes(kind: RestoreOwnerKind, owner: OwnerState | undefined): RestoreRejectCode[] {
  if (!owner) return ['OWNER_NOT_FOUND'];
  if (!owner.active) return [kind === 'STUDENT' ? 'STUDENT_ARCHIVED' : 'STAFF_INACTIVE'];
  const codes: RestoreRejectCode[] = [];
  if (owner.reservation) codes.push('OWNER_HAS_RESERVATION');
  if (owner.activeCards.length > 0) codes.push('OWNER_HAS_CARD');
  return codes;
}

async function createReservations(tx: Tx, kind: RestoreOwnerKind, schoolId: string, rows: readonly RestoreRow[]): Promise<void> {
  if (kind === 'STUDENT') {
    await tx.schoolCardReservation.createMany({ data: rows.map((r) => ({ schoolId, studentId: r.ownerId, number: r.number })) });
  } else {
    await tx.schoolStaffCardReservation.createMany({ data: rows.map((r) => ({ schoolId, staffId: r.ownerId, number: r.number })) });
  }
}

/**
 * Tekshiradi va hech qanday muammo bo'lmasa partiya yozuvlarini yaratadi (chaqiruvchining tranzaksiyasida). Muammo bo'lsa
 * hech narsa yozmaydi — chaqiruvchi rad etadi (`restoreRejected`) yoki tranzaksiyani bekor qiladi.
 */
export async function restoreCardNumbers(tx: Tx, kind: RestoreOwnerKind, schoolId: string, input: readonly RestoreRow[]): Promise<RestoreOutcome> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`school-card:${schoolId}`}, 0))`;
  const rows = input.map((r) => ({ ownerId: r.ownerId, number: compactNumber(r.number) }));
  const owners = await loadOwners(tx, kind, schoolId, [...new Set(rows.map((r) => r.ownerId))]);
  const alreadyRestored = rows.flatMap((row, index) => (isAlreadyRestored(owners.get(row.ownerId), row.number) ? [index] : []));
  const done = new Set(alreadyRestored);
  const pendingIndexes = rows.map((_, index) => index).filter((index) => !done.has(index));
  const pending = pendingIndexes.map((index) => rows[index]);
  const taken = await takenCardNumbers(tx, pending.map((row) => row.number));
  const ownerProblems = pendingIndexes.flatMap((index) => {
    const row = rows[index];
    const codes = [...ownerCodes(kind, owners.get(row.ownerId)), ...(taken.has(row.number) ? (['NUMBER_TAKEN'] as const) : [])];
    return codes.map((code) => ({ index, code }));
  });
  // Barqaror saralash: bir qatorda avval so'rov xatolari, keyin ega va raqam.
  const problems = [...requestProblems(rows), ...ownerProblems].sort((a, b) => a.index - b.index);
  if (problems.length > 0) return { created: 0, alreadyRestored, problems };
  if (pending.length > 0) await createReservations(tx, kind, schoolId, pending);
  return { created: pending.length, alreadyRestored, problems: [] };
}

/** Rad etildi — hech narsa yozilmadi (409): `problems` — so'rovdagi qator indeksi va sababi. */
export function restoreRejected(problems: readonly RestoreProblem[]): ConflictException {
  return new ConflictException({ code: 'CARD_RESTORE_REJECTED', message: 'Card numbers were not restored', problems });
}

/** Audit yozuvi: faqat soni (ism ham, raqam ham yozilmaydi). */
export function restoreAuditEntry(kind: RestoreOwnerKind, count: number): AuditEntry {
  return kind === 'STUDENT'
    ? { module: 'STUDENTS', action: 'card.restore', summary: `${count} ta o'quvchining karta raqami tiklandi`, params: { count } }
    : { module: 'STAFF', action: 'card.restore', summary: `${count} ta xodimning karta raqami tiklandi`, params: { count } };
}
