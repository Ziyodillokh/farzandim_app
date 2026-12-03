/**
 * Kichik XLSX o'quvchi (kutubxonasiz): birinchi varaq kataklari → `string[][]` (satrlar Excel tartibida,
 * bo'sh satr — `[]`, oxiridagi bo'sh kataklar kesiladi). ZIP markaziy katalogi o'qiladi; siqilgan
 * qismlar brauzerning `DecompressionStream('deflate-raw')` bilan ochiladi. Umumiy satrlar (sharedStrings),
 * rich text, inlineStr, formula natijasi va sonlar qo'llab-quvvatlanadi; sana / formatlash o'girilmaydi.
 * Zararli fayldan himoya: ochilgan qism ≤ 20 MB, ≤ 5000 satr, ≤ 100 ustun.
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

/** `<tag ...>ichki</tag>` yoki `<tag .../>`; nom maydoni prefiksi (`x:`) ixtiyoriy. */
const element = (tag: string) => new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/(?:\\w+:)?${tag}>)`, 'g');

function attr(attrs: string, name: string): string | null {
  const match = new RegExp(`(?:^|\\s)(?:\\w+:)?${name}=(?:"([^"]*)"|'([^']*)')`).exec(attrs);
  return match ? decodeXml(match[1] ?? match[2] ?? '') : null;
}

/** Barcha `<t>` matnlari (fonetik `<rPh>` qismisiz). */
function textOf(inner: string): string {
  const clean = inner.replace(element('rPh'), '');
  return [...clean.matchAll(element('t'))].map((m) => decodeXml(m[2] ?? '')).join('');
}

function sharedStrings(xml: string | null): string[] {
  return xml ? [...xml.matchAll(element('si'))].map((m) => textOf(m[2] ?? '')) : [];
}

async function firstSheetPath(bytes: Uint8Array, entries: Map<string, ZipEntry>): Promise<string> {
  const fallback = 'xl/worksheets/sheet1.xml';
  const workbook = await readEntry(bytes, entries, 'xl/workbook.xml');
  const first = workbook ? element('sheet').exec(workbook) : null;
  const relId = first ? attr(first[1], 'id') : null;
  const rels = await readEntry(bytes, entries, 'xl/_rels/workbook.xml.rels');
  if (!relId || !rels) return fallback;
  for (const m of rels.matchAll(element('Relationship'))) {
    if (attr(m[1], 'Id') !== relId) continue;
    const target = attr(m[1], 'Target') ?? '';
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
  const raw = decodeXml(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(inner)?.[1] ?? '');
  if (type === 's') return shared[Number(raw)] ?? '';
  if (type === 'b') return raw === '1' ? 'TRUE' : 'FALSE';
  if (type === 'e') return '';
  if (type !== 'str' && /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(raw)) {
    const n = Number(raw);
    return Number.isSafeInteger(n) ? String(n) : raw;
  }
  return raw;
}

function sheetRows(xml: string, shared: readonly string[]): string[][] {
  const rows: string[][] = [];
  let nextRow = 1;
  for (const rowMatch of xml.matchAll(element('row'))) {
    const rowNo = Number(attr(rowMatch[1], 'r') ?? nextRow);
    if (!Number.isInteger(rowNo) || rowNo < 1 || rowNo > MAX_ROWS) throw new XlsxReadError('tooLarge');
    nextRow = rowNo + 1;
    const cells: string[] = [];
    let nextCol = 0;
    for (const c of (rowMatch[2] ?? '').matchAll(element('c'))) {
      const col = columnIndex(attr(c[1], 'r')) ?? nextCol;
      if (col >= MAX_COLS) throw new XlsxReadError('tooLarge');
      nextCol = col + 1;
      while (cells.length < col) cells.push('');
      cells[col] = cellValue(c[1], c[2] ?? '', shared);
    }
    while (cells.length > 0 && cells[cells.length - 1].trim() === '') cells.pop();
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
