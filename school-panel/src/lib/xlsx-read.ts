/**
 * Kichik XLSX o'quvchi (kutubxonasiz): birinchi varaq kataklari → `string[][]` (satrlar Excel tartibida,
 * bo'sh satr — `[]`, oxiridagi bo'sh kataklar kesiladi). ZIP markaziy katalogi o'qiladi; siqilgan
 * qismlar brauzerning `DecompressionStream('deflate-raw')` bilan ochiladi. Umumiy satrlar (sharedStrings),
 * rich text, inlineStr, formula natijasi va sonlar qo'llab-quvvatlanadi; sana / formatlash o'girilmaydi.
 * Zararli fayldan himoya: ochilgan qism ≤ 20 MB, ma'lumot ≤ 5000 satr / ≤ 100 ustun, XML chiziqli o'qiladi.
 */

export class XlsxReadError extends Error {
  constructor(readonly code: 'format' | 'browser' | 'tooLarge') {
    super(`xlsx:${code}`);
    this.name = 'XlsxReadError';
  }
}

const MAX_ENTRY_BYTES = 20 * 1024 * 1024;
const MAX_ROWS = 5000;
const MAX_COLS = 100;

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

type ZipEntry = { method: number; size: number; offset: number };

function zipEntries(bytes: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
    if (view.getUint32(i, true) === EOCD) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new XlsxReadError('format');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const entries = new Map<string, ZipEntry>();
  const decoder = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== CENTRAL) throw new XlsxReadError('format');
    const nameLen = view.getUint16(at + 28, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLen));
    entries.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), offset: view.getUint32(at + 42, true) });
    at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new XlsxReadError('browser');
  const reader = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(data.slice());
      controller.close();
    },
  })
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_ENTRY_BYTES) {
      await reader.cancel();
      throw new XlsxReadError('tooLarge');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

async function readEntry(bytes: Uint8Array, entries: Map<string, ZipEntry>, name: string): Promise<string | null> {
  const entry = entries.get(name);
  if (!entry) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (entry.offset + 30 > bytes.length || view.getUint32(entry.offset, true) !== LOCAL) throw new XlsxReadError('format');
  const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
  const data = bytes.subarray(start, start + entry.size);
  if (entry.method === 0) {
    if (data.length > MAX_ENTRY_BYTES) throw new XlsxReadError('tooLarge');
    return new TextDecoder().decode(data);
  }
  if (entry.method === 8) return new TextDecoder().decode(await inflateRaw(data));
  throw new XlsxReadError('format');
}

// ─── XML (oddiy, SpreadsheetML uchun yetarli) ─────────────────────────
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, ref: string) => {
    if (ref[0] !== '#') return ENTITIES[ref.toLowerCase()] ?? match;
    const code = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
}

type Element = { attrs: string; inner: string; start: number; end: number };

/**
 * `<tag ...>ichki</tag>` yoki `<tag .../>` (nom maydoni prefiksi, masalan `x:`, ixtiyoriy) — chiziqli
 * skaner: har bir teg uchun yopilish `indexOf` bilan oldinga qidiriladi va qidiruv o'sha joydan davom
 * etadi. Yopilmagan teg — darhol `format` xatosi (regex bilan buzilgan faylda brauzer qotib qolardi).
 */
function* elements(xml: string, tag: string): Generator<Element> {
  const open = new RegExp(`<((?:\\w+:)?)${tag}\\b`, 'g');
  for (let m = open.exec(xml); m; m = open.exec(xml)) {
    const tagEnd = xml.indexOf('>', open.lastIndex);
    if (tagEnd < 0) throw new XlsxReadError('format');
    const attrs = xml.slice(open.lastIndex, tagEnd);
    if (attrs.endsWith('/')) {
      yield { attrs: attrs.slice(0, -1), inner: '', start: m.index, end: tagEnd + 1 };
      open.lastIndex = tagEnd + 1;
      continue;
    }
    const close = `</${m[1]}${tag}>`;
    const closeAt = xml.indexOf(close, tagEnd + 1);
    if (closeAt < 0) throw new XlsxReadError('format');
    yield { attrs, inner: xml.slice(tagEnd + 1, closeAt), start: m.index, end: closeAt + close.length };
    open.lastIndex = closeAt + close.length;
  }
}

const first = (xml: string, tag: string): Element | undefined => elements(xml, tag).next().value ?? undefined;

function attr(attrs: string, name: string): string | null {
  const match = new RegExp(`(?:^|\\s)(?:\\w+:)?${name}=(?:"([^"]*)"|'([^']*)')`).exec(attrs);
  return match ? decodeXml(match[1] ?? match[2] ?? '') : null;
}

/** Barcha `<t>` matnlari (fonetik `<rPh>` qismisiz). */
function textOf(inner: string): string {
  let clean = '';
  let at = 0;
  for (const ph of elements(inner, 'rPh')) {
    clean += inner.slice(at, ph.start);
    at = ph.end;
  }
  clean += inner.slice(at);
  return [...elements(clean, 't')].map((t) => decodeXml(t.inner)).join('');
}

function sharedStrings(xml: string | null): string[] {
  return xml ? [...elements(xml, 'si')].map((si) => textOf(si.inner)) : [];
}

async function firstSheetPath(bytes: Uint8Array, entries: Map<string, ZipEntry>): Promise<string> {
  const fallback = 'xl/worksheets/sheet1.xml';
  const workbook = await readEntry(bytes, entries, 'xl/workbook.xml');
  const sheet = workbook ? first(workbook, 'sheet') : undefined;
  const relId = sheet ? attr(sheet.attrs, 'id') : null;
  const rels = await readEntry(bytes, entries, 'xl/_rels/workbook.xml.rels');
  if (!relId || !rels) return fallback;
  for (const rel of elements(rels, 'Relationship')) {
    if (attr(rel.attrs, 'Id') !== relId) continue;
    const target = attr(rel.attrs, 'Target') ?? '';
    return target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
  }
  return fallback;
}

function columnIndex(ref: string | null): number | null {
  const letters = ref ? /^([A-Z]+)\d*$/i.exec(ref)?.[1] : null;
  if (!letters) return null;
  return [...letters.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
}

function cellValue(attrs: string, inner: string, shared: readonly string[]): string {
  const type = attr(attrs, 't');
  if (type === 'inlineStr') return textOf(inner);
  const raw = decodeXml(first(inner, 'v')?.inner ?? '');
  if (type === 's') return shared[Number(raw)] ?? '';
  if (type === 'b') return raw === '1' ? 'TRUE' : 'FALSE';
  if (type === 'e') return '';
  if (type !== 'str' && /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(raw)) {
    const n = Number(raw);
    return Number.isSafeInteger(n) ? String(n) : raw;
  }
  return raw;
}

/**
 * Satrlar. Chegaradan (5000 satr / 100 ustun) tashqaridagi BO'SH kataklar va satrlar e'tiborsiz
 * (Excel ko'pincha formatlangan bo'sh satrlarni oxirida saqlaydi); ma'lumotli bo'lsa — `tooLarge`.
 */
function sheetRows(xml: string, shared: readonly string[]): string[][] {
  const rows: string[][] = [];
  let nextRow = 1;
  for (const row of elements(xml, 'row')) {
    const rowNo = Number(attr(row.attrs, 'r') ?? nextRow);
    if (!Number.isInteger(rowNo) || rowNo < 1) throw new XlsxReadError('format');
    nextRow = rowNo + 1;
    const cells: string[] = [];
    let nextCol = 0;
    for (const c of elements(row.inner, 'c')) {
      const col = columnIndex(attr(c.attrs, 'r')) ?? nextCol;
      nextCol = col + 1;
      const value = cellValue(c.attrs, c.inner, shared);
      if (col >= MAX_COLS || rowNo > MAX_ROWS) {
        if (value.trim()) throw new XlsxReadError('tooLarge');
        continue;
      }
      while (cells.length < col) cells.push('');
      cells[col] = value;
    }
    while (cells.length > 0 && cells[cells.length - 1].trim() === '') cells.pop();
    if (rowNo > MAX_ROWS || cells.length === 0) continue;
    while (rows.length < rowNo - 1) rows.push([]);
    rows[rowNo - 1] = cells;
  }
  return rows;
}

/** XLSX baytlari → birinchi varaq satrlari. ZIP emas / buzilgan — `XlsxReadError('format')`. */
export async function readXlsxRows(input: ArrayBuffer | Uint8Array): Promise<string[][]> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const entries = zipEntries(bytes);
  const sheet = await readEntry(bytes, entries, await firstSheetPath(bytes, entries));
  if (sheet === null) throw new XlsxReadError('format');
  return sheetRows(sheet, sharedStrings(await readEntry(bytes, entries, 'xl/sharedStrings.xml')));
}
