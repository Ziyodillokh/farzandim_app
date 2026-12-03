import type { CardImportRow, CardReservation } from '@/data/contracts';
import { normalizeReaderUid } from '@/data/schemas/cards';
import type { CsvColumn } from '@/lib/csv';

/**
 * Karta partiyasi fayllari: bosmaxona shabloni (eksport) va ta'minotchi fayli (raqam ↔ UID, import).
 */

/** Bosmaxona shabloni sarlavhalari — bosmaxona fayli bilan bir xil, interfeys tiliga bog'liq emas. */
export const PRINT_HEADERS = ['№', 'STUDENT ID', 'Ism', 'Familiya', 'Berilgan sana'] as const;

/** Bosmaxona ro'yxatining bitta qatori: tartib raqami (1 dan) va navbatdagi karta. */
export type PrintRow = { index: number; reservation: CardReservation };

/** Otasining ismi belgisi: «o'g'li / qizi» yoki -ovich / -evna kabi qo'shimcha. */
const PATRONYMIC_WORD = /^(o['ʻ’`]?g['ʻ’`]?li|ug['ʻ’`]?li|qizi|kizi)$/i;
const PATRONYMIC_SUFFIX = /(ovich|evich|ovna|evna)$/i;

/**
 * «Familiya Ism [Otasining ismi]» → { familiya, ism }, katta harflarda (shablondagidek).
 * Otasining ismi kartaga bosilmaydi; ikki so'zli ism (otasining ismi belgisi bo'lmasa) saqlanadi.
 */
export function splitStudentName(fullName: string): { familiya: string; ism: string } {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { familiya: '', ism: '' };
  if (words.length === 1) return { familiya: '', ism: words[0].toUpperCase() };
  const [familiya, ...rest] = words;
  const hasPatronymic =
    rest.length >= 2 && (PATRONYMIC_WORD.test(rest[rest.length - 1]) || rest.slice(1).some((w) => PATRONYMIC_SUFFIX.test(w)));
  const ism = hasPatronymic ? rest[0] : rest.join(' ');
  return { familiya: familiya.toUpperCase(), ism: ism.toUpperCase() };
}

/** "2026-11-24" → "24.11.2026"; noto'g'ri qiymat — bo'sh satr. */
export function formatIssuedDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}

/** Navbatdagi kartalar → tartib raqamli qatorlar (jadvaldagi tartibda). */
export function printRows(items: readonly CardReservation[]): PrintRow[] {
  return items.map((reservation, i) => ({ index: i + 1, reservation }));
}

/**
 * Bosmaxona shabloni: № · STUDENT ID (kartaga bosiladigan 10 xonali raqam) · Ism · Familiya ·
 * Berilgan sana (eksportda tanlanadi, har qatorga bir xil).
 */
export function printTemplateColumns(issuedOn: string): CsvColumn<PrintRow>[] {
  const date = formatIssuedDate(issuedOn);
  return [
    { header: PRINT_HEADERS[0], value: (r) => r.index },
    { header: PRINT_HEADERS[1], value: (r) => r.reservation.number },
    { header: PRINT_HEADERS[2], value: (r) => splitStudentName(r.reservation.studentName).ism },
    { header: PRINT_HEADERS[3], value: (r) => splitStudentName(r.reservation.studentName).familiya },
    { header: PRINT_HEADERS[4], value: () => date },
  ];
}

/** Bosmaxona jadvali (XLSX yoki CSV): sarlavha, qatorlar va Excel ustun kengliklari. */
export type PrintSheet = { header: string[]; rows: (string | number)[][]; widths: number[] };

/** O'quvchi kartalari bosmaxona jadvali (shablon: № · STUDENT ID · Ism · Familiya · Berilgan sana). */
export function studentPrintSheet(items: readonly CardReservation[], issuedOn: string): PrintSheet {
  const columns = printTemplateColumns(issuedOn);
  return {
    header: columns.map((c) => c.header),
    rows: printRows(items).map((r) => columns.map((c) => c.value(r) ?? '')),
    widths: [6, 16, 20, 22, 15],
  };
}

const NUMBER_HEADER = /raqam|number|номер|karta|card/i;
const UID_HEADER = /uid|serial|chip|чип/i;

/**
 * Ta'minotchi fayli → qatorlar. Sarlavha bo'lsa ustunlar nomidan topiladi (raqam / UID), aks holda
 * 1-ustun — raqam, 2-ustun — UID. UID o'nlik bo'lsa hex'ga o'giriladi; bo'sh qatorlar tashlanadi.
 */
export function importRowsFromCsv(cells: readonly (readonly string[])[]): CardImportRow[] {
  const rows = cells.filter((r) => r.some((c) => c.trim()));
  if (rows.length === 0) return [];
  const header = rows[0];
  const uidIdx = header.findIndex((h) => UID_HEADER.test(h));
  const numberIdx = header.findIndex((h, i) => i !== uidIdx && NUMBER_HEADER.test(h));
  const named = uidIdx >= 0 && numberIdx >= 0;
  const headerless = !named && !/\d/.test(header[0] ?? '');
  const body = named || headerless ? rows.slice(1) : rows;
  const [ni, ui] = named ? [numberIdx, uidIdx] : [0, 1];
  return body
    .map((r) => {
      const rawUid = (r[ui] ?? '').trim();
      return { number: (r[ni] ?? '').replace(/\s/g, ''), uid: normalizeReaderUid(rawUid) ?? rawUid };
    })
    .filter((r) => r.number || r.uid);
}
