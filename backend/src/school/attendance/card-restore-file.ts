// Tiklash to'plamidagi karta raqamlari fayli (`karta-raqamlari.csv`) — operator skripti
// (`scripts/school/restore-card-numbers.ts`) uchun sof funksiyalar: faylni o'qish, qator turi va egani ism bo'yicha topish.
// Fayl: UTF-8 (BOM bilan ham), «;» ajratgich, sarlavha `Karta raqami;Turi;Familiya;Ism;Sinf / lavozim;…` (ustunlar nomi
// bo'yicha topiladi, tartibi muhim emas). O'quvchi — Familiya + Ism + Sinf, xodim — F.I.Sh. (Familiya + Ism) bo'yicha;
// solishtirishda lotin / kirill, oʻ / o' / ö, tutuq belgilari, katta-kichik harf va bo'shliqlar farqsiz.
// Mos ega topilmasa yoki bir nechtasi mos kelsa — qator egasiz qoladi (taxmin qilinmaydi).

import { toAsciiSlug } from '../../modules/child-auth/child-credentials.helpers';
import { parseCsv } from '../assessments/psych/csv';
import { normalizeClassName } from '../students/student-import';
import type { RestoreOwnerKind } from './card-number-restore';

/** So'z ichidagi belgilar: harf, diakritik, raqam va tutuq belgilari (`oʻ`, `o'`, `Маъруф`); qolgani — so'z chegarasi. */
const WORD_SEPARATORS = /[^\p{L}\p{M}\p{N}ʻʼ‘’`´'ʹ′]+/u;
const MAX_WORD_LENGTH = 64;

/**
 * Ism kaliti: so'zlar lotincha, kichik harf, tutuq belgilari va diakritiklarsiz, bitta bo'shliq bilan. Kirill «е» lotinda
 * so'z boshida / unlidan keyin «ye» (Алиев = Aliyev) — «ye» va «e» bir xil; qo'sh harflar bitta (Abdulla = Abdula).
 */
export function nameKey(value: string): string {
  const words = value
    .normalize('NFC')
    .toLowerCase()
    .replace(/ş/g, 'sh')
    .replace(/ç/g, 'ch')
    .split(WORD_SEPARATORS)
    .map((word) => toAsciiSlug(word, MAX_WORD_LENGTH))
    .filter(Boolean);
  return words.join(' ').replace(/ye/g, 'e').replace(/([a-z])\1+/g, '$1');
}

/** Sinf kaliti: «7a», «7 - A», «7-А» (kirill), «7 «A»» → «7-A». */
export function classKey(value: string): string {
  return normalizeClassName(toAsciiSlug(value, MAX_WORD_LENGTH));
}

const KIND_BY_KEY: Readonly<Record<string, RestoreOwnerKind>> = { oquvchi: 'STUDENT', xodim: 'STAFF' };

/** «Turi» ustuni: «o'quvchi» / «xodim» (kirillda ham); boshqasi — null. */
export function ownerKindOf(value: string): RestoreOwnerKind | null {
  return KIND_BY_KEY[nameKey(value)] ?? null;
}

const COLUMNS = { number: 'karta raqami', kind: 'turi', lastName: 'familiya', firstName: 'ism', place: 'sinf lavozim' } as const;
type Column = keyof typeof COLUMNS;

export interface RestoreFileRow {
  /** Fayldagi qator raqami: sarlavha — 1 (bo'sh qatorlar sanalmaydi). */
  line: number;
  kind: RestoreOwnerKind | null;
  /** Bo'shliqlarsiz. */
  number: string;
  lastName: string;
  firstName: string;
  /** O'quvchi — sinf, xodim — lavozim (xodimni topishda ishlatilmaydi). */
  place: string;
}

function columnIndexes(header: readonly string[]): Record<Column, number> {
  const keys = header.map(nameKey);
  const columns = Object.keys(COLUMNS) as Column[];
  const missing = columns.filter((column) => !keys.includes(COLUMNS[column]));
  if (missing.length > 0) throw new Error(`Faylda ustun yo'q: ${missing.map((c) => COLUMNS[c]).join(', ')}`);
  return Object.fromEntries(columns.map((column) => [column, keys.indexOf(COLUMNS[column])])) as Record<Column, number>;
}

/** Fayl matni → qatorlar (sarlavha ustunlari nomi bo'yicha). Ustun yetishmasa — xato (ma'lumot ko'rsatilmaydi). */
export function readRestoreFile(text: string): RestoreFileRow[] {
  const [header, ...data] = parseCsv(text);
  const at = columnIndexes(header ?? []);
  const cell = (cells: readonly string[], column: Column) => (cells[at[column]] ?? '').trim();
  return data.map((cells, i) => ({
    line: i + 2,
    kind: ownerKindOf(cell(cells, 'kind')),
    number: cell(cells, 'number').replace(/\s/g, ''),
    lastName: cell(cells, 'lastName'),
    firstName: cell(cells, 'firstName'),
    place: cell(cells, 'place'),
  }));
}

export interface StudentCandidate {
  id: string;
  lastName: string;
  firstName: string;
  className: string;
}

export interface StaffCandidate {
  id: string;
  fullName: string;
}

export const studentKey = (lastName: string, firstName: string, className: string) =>
  `${nameKey(lastName)}|${nameKey(firstName)}|${classKey(className)}`;
export const staffKey = (fullName: string) => nameKey(fullName);

export type UnmatchedReason = 'UNKNOWN_KIND' | 'NOT_FOUND' | 'AMBIGUOUS';

export interface MatchedRow {
  line: number;
  kind: RestoreOwnerKind;
  ownerId: string;
  number: string;
}

export interface UnmatchedRow {
  line: number;
  kind: RestoreOwnerKind | null;
  reason: UnmatchedReason;
}

function idsByKey<T extends { id: string }>(items: readonly T[], key: (item: T) => string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const item of items) {
    const k = key(item);
    map.set(k, [...(map.get(k) ?? []), item.id]);
  }
  return map;
}

/** Fayl qatorlarini maktabdagi (faol) egalarga moslash: faqat aynan bitta mos kelsa. */
export function matchOwners(
  rows: readonly RestoreFileRow[],
  owners: { students: readonly StudentCandidate[]; staff: readonly StaffCandidate[] },
): { matched: MatchedRow[]; unmatched: UnmatchedRow[] } {
  const students = idsByKey(owners.students, (s) => studentKey(s.lastName, s.firstName, s.className));
  const staff = idsByKey(owners.staff, (s) => staffKey(s.fullName));
  const matched: MatchedRow[] = [];
  const unmatched: UnmatchedRow[] = [];
  for (const row of rows) {
    if (!row.kind) {
      unmatched.push({ line: row.line, kind: null, reason: 'UNKNOWN_KIND' });
      continue;
    }
    const ids =
      row.kind === 'STUDENT'
        ? (students.get(studentKey(row.lastName, row.firstName, row.place)) ?? [])
        : (staff.get(staffKey(`${row.lastName} ${row.firstName}`)) ?? []);
    if (ids.length === 1) matched.push({ line: row.line, kind: row.kind, ownerId: ids[0], number: row.number });
    else unmatched.push({ line: row.line, kind: row.kind, reason: ids.length === 0 ? 'NOT_FOUND' : 'AMBIGUOUS' });
  }
  return { matched, unmatched };
}
