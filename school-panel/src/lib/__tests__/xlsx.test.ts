import { describe, expect, it } from 'vitest';

import { buildXlsx, columnName, crc32, sheetXml } from '../xlsx';

const text = (s: string) => new TextEncoder().encode(s);

/** ZIP markaziy katalogini o'qib, fayl nomlari va ularning CRC'si to'g'riligini qaytaradi. */
function readZip(bytes: Uint8Array): { name: string; crcOk: boolean; body: string }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const endAt = bytes.length - 22;
  expect(view.getUint32(endAt, true)).toBe(0x06054b50);
  const count = view.getUint16(endAt + 10, true);
  let at = view.getUint32(endAt + 16, true);
  const out: { name: string; crcOk: boolean; body: string }[] = [];
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 20, true);
    const nameLen = view.getUint16(at + 28, true);
    const localAt = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    const dataAt = localAt + 30 + view.getUint16(localAt + 26, true);
    const data = bytes.subarray(dataAt, dataAt + size);
    out.push({ name, crcOk: crc32(data) === crc, body: new TextDecoder().decode(data) });
    at += 46 + nameLen;
  }
  return out;
}

describe('xlsx', () => {
  it('crc32 standart qiymatni beradi', () => {
    expect(crc32(text('123456789'))).toBe(0xcbf43926);
  });

  it('ustun nomlari', () => {
    expect([0, 4, 25, 26, 27].map(columnName)).toEqual(['A', 'E', 'Z', 'AA', 'AB']);
  });

  it("ZIP to'g'ri: 6 ta qism, CRC'lar mos", () => {
    const files = readZip(buildXlsx({ name: 'Bosmaxona', header: ['№', 'STUDENT ID'], rows: [[1, '5977014364']] }));
    expect(files.map((f) => f.name)).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/workbook.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/worksheets/sheet1.xml',
    ]);
    expect(files.every((f) => f.crcOk)).toBe(true);
    expect(files[2].body).toContain('<sheet name="Bosmaxona"');
  });

  it('raqam — son katak, karta raqami — matn katak, XML qochiriladi', () => {
    const x = sheetXml({ name: 's', header: ['№', 'STUDENT ID', 'Ism'], rows: [[1, '5977014364', 'A & <B>']] });
    expect(x).toContain('<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">№</t></is></c>');
    expect(x).toContain('<c r="A2" s="2"><v>1</v></c>');
    expect(x).toContain('<c r="B2" s="2" t="inlineStr"><is><t xml:space="preserve">5977014364</t></is></c>');
    expect(x).toContain('A &amp; &lt;B&gt;');
  });
});
