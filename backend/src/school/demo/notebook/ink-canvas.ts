// «Namuna maktabi» daftar rasmlari uchun kichik rastr (TZ P23): qog'oz fon, katak / chiziq, ruchka izi (silliq qalin
// chiziq, antialias) va PNG kodlash. Tashqi kutubxona yo'q (sharp kabi native paket qo'shilmaydi, `image-metadata.ts`
// qarori) — faqat `node:zlib`. Natija deterministik: bir xil chizish — bir xil bayt.

import { deflateSync } from 'node:zlib';

export type Rgb = readonly [number, number, number];
export type Point = readonly [number, number];

export class InkCanvas {
  /** Fon piksellari (RGB). */
  private readonly paper: Uint8Array;
  /** Ruchka qoplami, 0..1 (bir chiziqning ustma-ust bo'laklari to'qroq ko'rinmasin — maksimum olinadi). */
  private readonly ink: Float32Array;

  constructor(
    readonly width: number,
    readonly height: number,
    background: Rgb,
  ) {
    this.paper = new Uint8Array(width * height * 3);
    for (let i = 0; i < width * height; i++) this.paper.set(background, i * 3);
    this.ink = new Float32Array(width * height);
  }

  /** Fonga to'g'ri chiziq (katak, hoshiya): `x` yoki `y` bo'yicha, `thickness` piksel. */
  rule(axis: 'x' | 'y', at: number, thickness: number, color: Rgb): void {
    const from = Math.max(0, Math.round(at));
    const to = Math.min(axis === 'x' ? this.width : this.height, from + thickness);
    const length = axis === 'x' ? this.height : this.width;
    for (let a = from; a < to; a++) {
      for (let b = 0; b < length; b++) {
        const [x, y] = axis === 'x' ? [a, b] : [b, a];
        this.paper.set(color, (y * this.width + x) * 3);
      }
    }
  }

  /** Ruchka izi: nuqtalar ketma-ketligi bo'ylab `width` qalinlikdagi chiziq, uchlari yumaloq. */
  stroke(points: readonly Point[], width: number, opacity = 1): void {
    const r = width / 2;
    if (points.length === 1) this.segment(points[0]!, points[0]!, r, opacity);
    for (let i = 1; i < points.length; i++) this.segment(points[i - 1]!, points[i]!, r, opacity);
  }

  private segment([ax, ay]: Point, [bx, by]: Point, r: number, opacity: number): void {
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r - 1));
    const x1 = Math.min(this.width - 1, Math.ceil(Math.max(ax, bx) + r + 1));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r - 1));
    const y1 = Math.min(this.height - 1, Math.ceil(Math.max(ay, by) + r + 1));
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSq = dx * dx + dy * dy;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - ax;
        const py = y + 0.5 - ay;
        const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / lengthSq));
        const distance = Math.hypot(px - t * dx, py - t * dy);
        const coverage = Math.max(0, Math.min(1, r + 0.5 - distance)) * opacity;
        const i = y * this.width + x;
        if (coverage > this.ink[i]!) this.ink[i] = coverage;
      }
    }
  }

  /** Fon + ruchka (`color`) → PNG (RGB, 8 bit). */
  toPng(color: Rgb): Buffer {
    const rgb = new Uint8Array(this.paper.length);
    for (let i = 0; i < this.ink.length; i++) {
      const a = this.ink[i]!;
      for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.round(this.paper[i * 3 + c]! * (1 - a) + color[c]! * a);
    }
    return encodePng(this.width, this.height, rgb);
  }
}

// ── PNG ─────────────────────────────────────────────────────────────

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/**
 * Har qator uchun filtr (None / Sub / Up) — qoldiqlar yig'indisi eng kichigi. Qog'oz va katak qatorlari bir-biriga
 * o'xshash: «Up» ularni nolga aylantiradi, rasm kichik bo'ladi.
 */
export function encodePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  const candidates = [0, 1, 2].map(() => Buffer.alloc(stride));
  for (let y = 0; y < height; y++) {
    const row = rgb.subarray(y * stride, (y + 1) * stride);
    const above = y > 0 ? rgb.subarray((y - 1) * stride, y * stride) : null;
    let best = 0;
    let bestCost = Infinity;
    candidates.forEach((out, filter) => {
      let cost = 0;
      for (let i = 0; i < stride; i++) {
        const left = i >= 3 ? row[i - 3]! : 0;
        const up = above ? above[i]! : 0;
        const value = (row[i]! - (filter === 1 ? left : filter === 2 ? up : 0)) & 0xff;
        out[i] = value;
        cost += value < 128 ? value : 256 - value;
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = filter;
      }
    });
    raw[y * (stride + 1)] = best;
    candidates[best]!.copy(raw, y * (stride + 1) + 1);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bit, RGB, deflate, standart filtr, interlace yo'q
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
