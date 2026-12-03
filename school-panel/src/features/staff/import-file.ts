/**
 * Xodimlar importi: faylni o'qish (XLSX yoki CSV), ustunlarni sarlavha bo'yicha topish va namuna fayl.
 * Server / demo servis ustunlarni qat'iy tartibda oladi: [F.I.Sh., Telefon, Rol, Fan, Sinflar, Lavozim, Email].
 */
import { parseCsv } from '@/lib/csv';
import { downloadXlsx, type XlsxSheet } from '@/lib/xlsx';
import { readXlsxRows, XlsxReadError } from '@/lib/xlsx-read';

export const STAFF_FIELDS = ['fullName', 'phone', 'role', 'subject', 'classes', 'position', 'email'] as const;
type StaffField = (typeof STAFF_FIELDS)[number];

/** Sarlavha kaliti: kichik harf, faqat harflar ("F.I.Sh." → "fish", "Ф.И.О." → "фио"). */
const headerKey = (value: string) => value.toLowerCase().replace(/[^\p{L}]/gu, '');

const HEADER_ALIASES: Record<StaffField, readonly string[]> = {
  fullName: ['fish', 'фиш', 'фио', 'familiyaismotasiningismi', 'familiyaism', 'ismfamiliya', 'xodim', 'фамилияимяотчество', 'fullname', 'name'],
  phone: ['telefon', 'телефон', 'telefonraqami', 'номертелефона', 'phone', 'tel', 'тел'],
  role: ['rol', 'роль', 'role'],
  subject: ['fan', 'фан', 'fanlar', 'предмет', 'subject'],
  classes: ['sinflar', 'sinf', 'синфлар', 'синф', 'классы', 'класс', 'classes', 'class'],
  position: ['lavozim', 'лавозим', 'должность', 'position'],
  email: ['email', 'pochta', 'почта', 'электроннаяпочта'],
};

const FIELD_BY_KEY = new Map(
  (Object.entries(HEADER_ALIASES) as [StaffField, readonly string[]][]).flatMap(([field, keys]) => keys.map((k) => [k, field] as const)),
);

/** Sarlavha qatori shu oraliqda qidiriladi (tepada sarlavha / izoh bo'lishi mumkin). */
const HEADER_SEARCH_ROWS = 10;

export type StaffSheet = {
  /** Server tartibidagi qatorlar. */
  rows: string[][];
  /** Har qatorning fayldagi raqami (xatoni «12-qator» deb ko'rsatish uchun). */
  sourceRows: number[];
};

/**
 * Fayl kataklari → server tartibi. Sarlavha («F.I.Sh.» / «ФИО» ustuni bor qator) topilsa — ustunlar
 * nomi bo'yicha (tartib va ortiqcha ustunlar, masalan «№», ahamiyatsiz); topilmasa — namuna tartibi.
 */
export function mapStaffSheet(cells: readonly (readonly string[])[]): StaffSheet {
  const headerAt = cells
    .slice(0, HEADER_SEARCH_ROWS)
    .findIndex((row) => row.some((c) => FIELD_BY_KEY.get(headerKey(c)) === 'fullName'));
  const columns: Array<number | undefined> =
    headerAt < 0
      ? STAFF_FIELDS.map((_, i) => i)
      : STAFF_FIELDS.map((field) => {
          const index = cells[headerAt].findIndex((c) => FIELD_BY_KEY.get(headerKey(c)) === field);
          return index < 0 ? undefined : index;
        });
  const rows: string[][] = [];
  const sourceRows: number[] = [];
  cells.forEach((row, i) => {
    if (i <= headerAt) return;
    const mapped = columns.map((col) => (col === undefined ? '' : (row[col] ?? '').trim()));
    if (!mapped.some(Boolean)) return;
    rows.push(mapped);
    sourceRows.push(i + 1);
  });
  return { rows, sourceRows };
}

/** Xodimlar ro'yxati uchun yetarli (500 qator ≈ 50 KB); katta fayl brauzerni band qilmasin. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** `.xlsx` yoki `.csv` → kataklar. Boshqa format (eski `.xls`) — `XlsxReadError('format')`. */
export async function readStaffFile(file: File): Promise<string[][]> {
  if (file.size > MAX_FILE_BYTES) throw new XlsxReadError('tooLarge');
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || file.type === 'text/csv') return parseCsv(await file.text());
  if (name.endsWith('.xlsx')) return readXlsxRows(await file.arrayBuffer());
  throw new XlsxReadError('format');
}

export type TemplateText = {
  fileName: string;
  sheet: string;
  guideSheet: string;
  headers: Record<StaffField, string>;
  /** Namuna qatorlari (telefonlari soxta: +998 90 000 00 0X — import qilinmaydi). */
  examples: readonly (readonly string[])[];
  guideHeader: readonly string[];
  guideRows: readonly (readonly string[])[];
  classesTitle: string;
  classesNone: string;
  /** Sinf rahbari ismi bilan qator matni. */
  homeroomOf: (name: string) => string;
  homeroomFree: string;
};

const WIDTHS = [34, 20, 18, 16, 16, 26, 26];

/** Namuna: 1-varaq — to'ldiriladigan jadval (misol qatorlari bilan), 2-varaq — ko'rsatma va maktab sinflari. */
export function downloadStaffTemplate(text: TemplateText, classes: ReadonlyArray<{ name: string; homeroomName: string | null }>): void {
  const sheet: XlsxSheet = {
    name: text.sheet,
    header: STAFF_FIELDS.map((f) => text.headers[f]),
    rows: text.examples,
    widths: WIDTHS,
  };
  const classRows = classes.length
    ? classes.map((c) => [c.name, c.homeroomName ? text.homeroomOf(c.homeroomName) : text.homeroomFree, '', ''])
    : [[text.classesNone, '', '', '']];
  const guide: XlsxSheet = {
    name: text.guideSheet,
    header: text.guideHeader,
    rows: [...text.guideRows, ['', '', '', ''], [text.classesTitle, '', '', ''], ...classRows],
    widths: [18, 14, 60, 28],
  };
  downloadXlsx(text.fileName, [sheet, guide]);
}
