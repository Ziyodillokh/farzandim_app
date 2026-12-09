// «Namuna maktabi» daftar sahifalari (TZ P23): o'quvchi topshirgan ish rasmi o'rnida — katakli (matematika) va chiziqli
// (ingliz tili) daftarga ruchka bilan yozilgan yechim. Hammasi kodda chiziladi (stock / uchinchi tomon rasmi yo'q),
// qo'l yozuvi tebranishi urug'li tasodifiy sondan — har safar bir xil PNG.

import { InkCanvas, Point, Rgb } from './ink-canvas';
import { glyphOf, Stroke } from './stroke-font';

export interface Fraction {
  num: string;
  den: string;
}
export type Token = string | Fraction;

export interface NotebookPage {
  paper: 'grid' | 'lined';
  /** Tebranish urug'i (sahifalar bir-biridan farq qilsin). */
  seed: number;
  title: readonly string[];
  lines: readonly (readonly Token[])[];
}

const WIDTH = 1000;
const HEIGHT = 1320;
const MARGIN_X = 100;
const TEXT_X = 132;
const PAPER: Rgb = [252, 251, 246];
const GRID: Rgb = [200, 216, 236];
const MARGIN: Rgb = [236, 150, 150];
const INK: Rgb = [30, 56, 140];
const PEN_WIDTH = 3.1;

/** Katakli daftar: katak, harf o'lchami (birlik — px), misollar orasidagi qatorlar. */
const GRID_CELL = 44;
const GRID_UNIT = 24;
const GRID_PROBLEM_ROWS = 3;
/** Chiziqli daftar. */
const LINE_GAP = 64;
const LINED_UNIT = 21;

const SLANT = 0.18;
const LETTER_GAP = 0.12;
const TOKEN_GAP = 0.55;
const FRACTION_PAD = 0.25;
/** Kasr chizig'idan surat / maxrajgacha, px. */
const FRACTION_SPACE = 6;
const DIGIT_HEIGHT = 1.4;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Catmull-Rom: nuqtalar orqali silliq egri chiziq. */
function smooth(points: readonly Point[], steps = 6): Point[] {
  if (points.length < 3) return [...points];
  const out: Point[] = [points[0]!];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const at = (k: 0 | 1) =>
        0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
      out.push([at(0), at(1)]);
    }
  }
  return out;
}

/** Bitta qator yozuvi: qalam joyi, tayanch chiziq qiyaligi va qo'l tebranishi. */
class Writer {
  private readonly tilt: number;

  constructor(
    private readonly canvas: InkCanvas,
    private readonly rnd: () => number,
    private readonly unit: number,
    private readonly startX: number,
    private readonly baseline: number,
  ) {
    this.tilt = this.jitter(0.008);
  }

  private jitter(amount: number): number {
    return (this.rnd() * 2 - 1) * amount;
  }

  /** `x` dagi tayanch chiziq (qator biroz qiya ketadi). */
  baselineAt(x: number, lift = 0): number {
    return this.baseline + (x - this.startX) * this.tilt - lift;
  }

  /** Matn kengligi (birlikda, tebranishsiz) — markazlash va kasr uchun. */
  static measure(text: string): number {
    return [...text].reduce((sum, ch) => sum + glyphOf(ch).width + LETTER_GAP, 0) - LETTER_GAP;
  }

  /** Matnni `x` dan yozadi (`lift` px — tayanch chiziqdan yuqoriga); oxirgi `x` ni qaytaradi. */
  write(text: string, x: number, lift = 0): number {
    let pen = x;
    for (const ch of text) {
      const glyph = glyphOf(ch);
      const scale = 1 + this.jitter(0.04);
      const dx = this.jitter(0.03);
      const dy = this.jitter(0.035);
      const base = this.baselineAt(pen, lift);
      for (const stroke of glyph.strokes) this.pen(stroke, (gx, gy) => [gx * scale + dx, gy * scale + dy], pen, base);
      pen += (glyph.width * scale + LETTER_GAP) * this.unit;
    }
    return pen;
  }

  /** Qo'lda tortilgan to'g'ri chiziq (kasr chizig'i, tagiga chizish). */
  line(x0: number, x1: number, lift: number): void {
    const y0 = this.baselineAt(x0, lift) + this.jitter(1.2);
    const y1 = this.baselineAt(x1, lift) + this.jitter(1.2);
    const mid: Point = [(x0 + x1) / 2, (y0 + y1) / 2 + this.jitter(1)];
    this.canvas.stroke(smooth([[x0, y0], mid, [x1, y1]]), PEN_WIDTH * 0.9, 0.95);
  }

  private pen(stroke: Stroke, warp: (x: number, y: number) => Point, x: number, base: number): void {
    const local = stroke.points.map(([gx, gy]) => {
      const [wx, wy] = warp(gx, gy);
      return [wx + this.jitter(0.012), wy + this.jitter(0.012)] as const;
    });
    const path = (stroke.smooth ? smooth(local) : local).map(([gx, gy]): Point => [x + (gx + gy * SLANT) * this.unit, base - gy * this.unit]);
    this.canvas.stroke(path, PEN_WIDTH + this.jitter(0.25), 0.92 + this.jitter(0.06));
  }
}

function drawGridPaper(canvas: InkCanvas): void {
  for (let y = GRID_CELL; y < HEIGHT; y += GRID_CELL) canvas.rule('y', y, 1, GRID);
  for (let x = GRID_CELL / 2; x < WIDTH; x += GRID_CELL) canvas.rule('x', x, 1, GRID);
  canvas.rule('x', MARGIN_X, 2, MARGIN);
}

function drawLinedPaper(canvas: InkCanvas): void {
  for (let y = LINE_GAP * 2; y < HEIGHT; y += LINE_GAP) canvas.rule('y', y, 1, GRID);
  canvas.rule('x', MARGIN_X, 2, MARGIN);
}

/** Kasr yoki oddiy belgi kengligi (birlikda). */
function tokenWidth(token: Token): number {
  if (typeof token === 'string') return Writer.measure(token);
  return Math.max(Writer.measure(token.num), Writer.measure(token.den)) + 2 * FRACTION_PAD;
}

/** Katakli sahifadagi misol qatori: belgilar kasr chizig'i balandligida, kasrlar ustma-ust. */
function writeProblem(writer: Writer, tokens: readonly Token[], unit: number): void {
  const middle = (DIGIT_HEIGHT / 2) * unit;
  let x = TEXT_X;
  for (const token of tokens) {
    const width = tokenWidth(token) * unit;
    if (typeof token === 'string') {
      writer.write(token, x, -middle);
    } else {
      const center = x + width / 2;
      writer.write(token.num, center - (Writer.measure(token.num) * unit) / 2, FRACTION_SPACE);
      writer.line(x, x + width, 0);
      writer.write(token.den, center - (Writer.measure(token.den) * unit) / 2, -FRACTION_SPACE - DIGIT_HEIGHT * unit);
    }
    x += width + TOKEN_GAP * unit;
  }
}

/** Sahifani PNG ga chizadi. */
export function renderNotebookPage(page: NotebookPage): Buffer {
  const canvas = new InkCanvas(WIDTH, HEIGHT, PAPER);
  const rnd = mulberry32(page.seed);
  const grid = page.paper === 'grid';
  if (grid) drawGridPaper(canvas);
  else drawLinedPaper(canvas);
  const unit = grid ? GRID_UNIT : LINED_UNIT;
  const titleRow = (i: number) => (grid ? (3 + i * 2) * GRID_CELL : (2 + i) * LINE_GAP);

  page.title.forEach((text, i) => {
    const width = Writer.measure(text) * unit;
    const x = TEXT_X + (WIDTH - TEXT_X - width) / 2;
    const writer = new Writer(canvas, rnd, unit, x, titleRow(i));
    writer.write(text, x);
    if (i === page.title.length - 1) writer.line(x - 6, x + width + 6, -0.4 * unit);
  });

  const firstRow = titleRow(page.title.length) + (grid ? GRID_CELL * 2 : LINE_GAP);
  page.lines.forEach((tokens, i) => {
    const baseline = firstRow + i * (grid ? GRID_PROBLEM_ROWS * GRID_CELL : LINE_GAP);
    const writer = new Writer(canvas, rnd, unit, TEXT_X, baseline);
    if (grid) writeProblem(writer, tokens, unit);
    else writer.write(tokens.filter((t): t is string => typeof t === 'string').join(' '), TEXT_X);
  });
  return canvas.toPng(INK);
}

// ── Sahifalar ───────────────────────────────────────────────────────

const f = (num: string, den: string): Fraction => ({ num, den });

/** «Kasrlarni qo'shish: 1–12-misollar» (6-B, matematika) — ikki sahifa. */
export const FRACTIONS_PAGES: readonly NotebookPage[] = [
  {
    paper: 'grid',
    seed: 61,
    title: ['Uy ishi', "Kasrlarni qo'shish"],
    lines: [
      ['1)', f('1', '5'), '+', f('2', '5'), '=', f('3', '5')],
      ['2)', f('3', '8'), '+', f('4', '8'), '=', f('7', '8')],
      ['3)', f('2', '9'), '+', f('5', '9'), '=', f('7', '9')],
      ['4)', f('1', '4'), '+', f('1', '2'), '=', f('1', '4'), '+', f('2', '4'), '=', f('3', '4')],
      ['5)', f('1', '3'), '+', f('1', '6'), '=', f('2', '6'), '+', f('1', '6'), '=', f('3', '6'), '=', f('1', '2')],
      ['6)', f('2', '7'), '+', f('3', '7'), '=', f('5', '7')],
    ],
  },
  {
    paper: 'grid',
    seed: 62,
    title: ['Davomi'],
    lines: [
      ['7)', f('3', '10'), '+', f('1', '5'), '=', f('3', '10'), '+', f('2', '10'), '=', f('5', '10'), '=', f('1', '2')],
      ['8)', f('1', '2'), '+', f('1', '3'), '=', f('3', '6'), '+', f('2', '6'), '=', f('5', '6')],
      ['9)', f('2', '3'), '+', f('1', '4'), '=', f('8', '12'), '+', f('3', '12'), '=', f('11', '12')],
      ['10)', f('3', '4'), '+', f('1', '8'), '=', f('6', '8'), '+', f('1', '8'), '=', f('7', '8')],
      ['11)', f('1', '6'), '+', f('2', '3'), '=', f('1', '6'), '+', f('4', '6'), '=', f('5', '6')],
      ['12)', f('2', '5'), '+', f('3', '10'), '=', f('4', '10'), '+', f('3', '10'), '=', f('7', '10')],
    ],
  },
];

/** «Present Perfect: 10 ta gap tuzing» (9-A, ingliz tili; har gapda «already» yoki «yet»). */
export const PRESENT_PERFECT_PAGES: readonly NotebookPage[] = [
  {
    paper: 'lined',
    seed: 91,
    title: ['Present Perfect'],
    lines: [
      ['1. I have already done my homework.'],
      ['2. She has already read this book.'],
      ['3. We have not visited Samarkand yet.'],
      ['4. Have you cleaned your room yet?'],
      ['5. They have already eaten lunch.'],
      ['6. My brother has not called me yet.'],
      ['7. I have already written the letter.'],
      ['8. Has the bus arrived yet?'],
      ['9. We have already watched this film.'],
      ['10. The lesson has not started yet.'],
    ],
  },
];
