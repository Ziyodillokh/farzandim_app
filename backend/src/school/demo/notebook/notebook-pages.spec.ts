import { sniffImage } from '../../homework/homework-image';
import { FRACTIONS_PAGES, NotebookPage, PRESENT_PERFECT_PAGES, renderNotebookPage } from './notebook-pages';
import { glyphOf } from './stroke-font';

const MAX_BYTES = 200 * 1024;
const PAGES: readonly NotebookPage[] = [...FRACTIONS_PAGES, ...PRESENT_PERFECT_PAGES];

/** IHDR: imzodan (8) va bo'lak uzunligi + turidan (8) keyin kenglik va balandlik (big-endian). */
const pngSize = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

describe('renderNotebookPage («Namuna maktabi» daftar sahifalari)', () => {
  const rendered = PAGES.map((page) => renderNotebookPage(page));

  it('har sahifa — uy ishi proksisi qabul qiladigan PNG, 1000×1320, ≤200 KB', () => {
    for (const png of rendered) {
      expect(sniffImage(png)).toEqual({ contentType: 'image/png', ext: 'png' });
      expect(pngSize(png)).toEqual({ width: 1000, height: 1320 });
      expect(png.length).toBeLessThanOrEqual(MAX_BYTES);
    }
  });

  it('deterministik: bir xil sahifa — bir xil baytlar (har tun bir xil rasm)', () => {
    expect(renderNotebookPage(PAGES[0]!).equals(rendered[0]!)).toBe(true);
  });

  it('sahifalar bir-biridan farq qiladi', () => {
    expect(new Set(rendered.map((png) => png.toString('base64'))).size).toBe(PAGES.length);
  });

  it("shrift: sahifalardagi har bir belgi bor, yo'q belgi — jim tushib qolmaydi, xato", () => {
    const text = PAGES.flatMap((p) => [...p.title, ...p.lines.flat().map((t) => (typeof t === 'string' ? t : `${t.num}${t.den}`))]);
    for (const ch of new Set(text.join(''))) expect(() => glyphOf(ch)).not.toThrow();
    expect(() => glyphOf('ж')).toThrow(/no glyph/);
  });
});
