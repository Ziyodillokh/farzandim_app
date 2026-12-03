import { describe, expect, it } from 'vitest';

import { buildXlsx, crc32 } from '../xlsx';
import { readXlsxRows, XlsxReadError } from '../xlsx-read';

const enc = new TextEncoder();

async function deflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new ReadableStream<BufferSource>({
    start(c) {
      c.enqueue(data.slice());
      c.close();
    },
  }).pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Excel kabi siqilgan (DEFLATE) ZIP — o'quvchi siqilgan yo'lni ham sinasin. */
async function zipDeflated(files: Record<string, string>): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [fileName, text] of Object.entries(files)) {
    const raw = enc.encode(text);
    const data = await deflateRaw(raw);
    const name = enc.encode(fileName);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(8, 8, true);
    local.setUint32(14, crc32(raw), true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, raw.length, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(10, 8, true);
    entry.setUint32(16, crc32(raw), true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, raw.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, central.length / 2, true);
  end.setUint16(10, central.length / 2, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const RELS_NS = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';

describe('xlsx-read', () => {
  it('panelning o\'z XLSX fayli (STORE): matn, son, bo\'sh katak, maxsus belgilar', async () => {
    const bytes = buildXlsx({
      name: 'Xodimlar',
      header: ['F.I.Sh.', 'Telefon', 'Izoh'],
      rows: [
        ["Tosheva Malika O'g'li", '+998 90 000 00 01', 'A & B <c>'],
        ['Nazarova Saida', 901234567, null],
      ],
    });
    expect(await readXlsxRows(bytes)).toEqual([
      ['F.I.Sh.', 'Telefon', 'Izoh'],
      ["Tosheva Malika O'g'li", '+998 90 000 00 01', 'A & B <c>'],
      ['Nazarova Saida', '901234567'],
    ]);
  });

  it('Excel kabi siqilgan fayl: sharedStrings, rich text, bo\'shliqlar, ikkinchi varaq e\'tiborsiz', async () => {
    const bytes = await zipDeflated({
      '[Content_Types].xml': '<Types/>',
      'xl/workbook.xml': `<workbook ${NS} xmlns:r="r"><sheets><sheet name="Ro'yxat" sheetId="7" r:id="rId9"/><sheet name="B" sheetId="8" r:id="rId2"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships ${RELS_NS}><Relationship Target="/xl/worksheets/data.xml" Id="rId9" Type="ws"/><Relationship Id="rId2" Type="ws" Target="worksheets/other.xml"/></Relationships>`,
      'xl/sharedStrings.xml': `<sst ${NS} count="3"><si><t>Ism</t></si><si><r><t>Tosh</t></r><r><rPr><b/></rPr><t xml:space="preserve">eva &amp; Co</t></r><rPh><t>X</t></rPh></si><si><t/></si></sst>`,
      'xl/worksheets/data.xml': `<worksheet ${NS}><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Sinf &#8211; 6</t></is></c></row>
        <row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3"><v>9.01234567E8</v></c><c r="C3" t="b"><v>1</v></c><c r="D3" t="s"><v>2</v></c><c r="E3" s="2"/></row>
      </sheetData></worksheet>`,
      'xl/worksheets/other.xml': `<worksheet ${NS}><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Boshqa</t></is></c></row></sheetData></worksheet>`,
    });
    expect(await readXlsxRows(bytes)).toEqual([['Ism', '', 'Sinf – 6'], [], ['Tosheva & Co', '901234567', 'TRUE']]);
  });

  it('nom maydoni prefiksli (x:) va r atributsiz kataklar', async () => {
    const X = 'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    const bytes = await zipDeflated({
      'xl/workbook.xml': `<x:workbook ${X}><x:sheets><x:sheet name="S" sheetId="1" r:id="rId1"/></x:sheets></x:workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships ${RELS_NS}><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': `<x:worksheet ${X}><x:sheetData><x:row><x:c t="inlineStr"><x:is><x:t>a</x:t></x:is></x:c><x:c><x:v>2</x:v></x:c></x:row><x:row><x:c t="str"><x:v>b</x:v></x:c></x:row></x:sheetData></x:worksheet>`,
    });
    expect(await readXlsxRows(bytes)).toEqual([['a', '2'], ['b']]);
  });

  it('ZIP emas (eski .xls, matn) — XlsxReadError', async () => {
    await expect(readXlsxRows(enc.encode('Familiya,Ism\nA,B'))).rejects.toBeInstanceOf(XlsxReadError);
    await expect(readXlsxRows(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]))).rejects.toThrow(XlsxReadError);
  });

  it('yopilmagan teglar — tez «format» xatosi (brauzer qotmaydi)', async () => {
    const cells = '<c r="A1"><v>1</v>'.repeat(200_000);
    const bytes = await zipDeflated({
      'xl/workbook.xml': `<workbook ${NS}><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships ${RELS_NS}><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': `<worksheet ${NS}><sheetData><row r="1">${cells}</row></sheetData></worksheet>`,
    });
    const started = performance.now();
    await expect(readXlsxRows(bytes)).rejects.toMatchObject({ code: 'format' });
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('oxiridagi formatlangan bo\'sh satr va ustunlar e\'tiborsiz', async () => {
    const bytes = await zipDeflated({
      'xl/workbook.xml': `<workbook ${NS}><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships ${RELS_NS}><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': `<worksheet ${NS}><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>a</t></is></c><c r="ZZ1" s="3"/></row><row r="1048576" s="2"><c r="A1048576" s="2"/></row></sheetData></worksheet>`,
    });
    expect(await readXlsxRows(bytes)).toEqual([['a']]);
  });

  it('juda katta katak manzili rad etiladi', async () => {
    const bytes = await zipDeflated({
      'xl/workbook.xml': `<workbook ${NS}><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships ${RELS_NS}><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': `<worksheet ${NS}><sheetData><row r="1048576"><c r="XFD1048576"><v>1</v></c></row></sheetData></worksheet>`,
    });
    await expect(readXlsxRows(bytes)).rejects.toThrow(XlsxReadError);
  });
});
