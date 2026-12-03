/**
 * Xodim kartalari bosmaxona fayllari: jadval (o'quvchilar shablonidek + lavozim va rasm fayli) va
 * rasmlar arxivi (ZIP, har bir rasm «<karta raqami>.jpg» — bosmaxona rasmni shu nom bilan kartaga qo'yadi).
 */
import type { StaffCardReservation } from '@/data/contracts';
import { formatIssuedDate, type PrintSheet, splitStudentName } from '@/features/cards/batch-csv';
import { zipStore } from '@/lib/xlsx';

/** Bosmaxona shabloni sarlavhalari — interfeys tiliga bog'liq emas (bosmaxona fayli bilan bir xil). */
export const STAFF_PRINT_HEADERS = ['№', 'XODIM ID', 'Ism', 'Familiya', 'Lavozim', 'Rasm', 'Berilgan sana'] as const;

export const photoFileName = (number: string) => `${number}.jpg`;

/** № · XODIM ID (kartaga bosiladigan 10 xonali raqam) · Ism · Familiya · Lavozim · Rasm · Berilgan sana. */
export function staffPrintSheet(items: readonly StaffCardReservation[], issuedOn: string): PrintSheet {
  const date = formatIssuedDate(issuedOn);
  return {
    header: [...STAFF_PRINT_HEADERS],
    rows: items.map((r, i) => {
      const { ism, familiya } = splitStudentName(r.staffName);
      return [i + 1, r.number, ism, familiya, r.position, r.hasPhoto ? photoFileName(r.number) : '', date];
    }),
    widths: [6, 16, 20, 22, 28, 18, 15],
  };
}

/** `data:image/...;base64,…` → baytlar (noto'g'ri bo'lsa — null). */
export function dataUrlBytes(dataUrl: string): Uint8Array | null {
  const match = /^data:image\/[a-z+]+;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const binary = atob(match[1]!);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/** Rasm JPEG emas (PNG / WebP) bo'lsa — brauzerda JPEG'ga o'giriladi; o'girib bo'lmasa — xato (rasm tashlab ketiladi). */
async function toJpegDataUrl(dataUrl: string): Promise<string> {
  if (dataUrl.startsWith('data:image/jpeg')) return dataUrl;
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2d context unavailable');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.95);
}

/** JPEG baytlari yoki null (o'girish / o'qish xatosi — bitta buzuq rasm butun arxivni to'xtatmaydi). */
async function jpegBytes(photo: string, convert: (dataUrl: string) => Promise<string>): Promise<Uint8Array | null> {
  try {
    const jpeg = await convert(photo);
    return jpeg.startsWith('data:image/jpeg;') ? dataUrlBytes(jpeg) : null;
  } catch {
    return null;
  }
}

export type PhotosZip = { zip: Uint8Array<ArrayBuffer>; files: number; skipped: string[] };

/** Rasmlar arxivi: `<raqam>.jpg` fayllari (JPEG'ga o'girilgan); o'qib bo'lmaganlar raqami `skipped`da. */
export async function staffPhotosZip(photos: ReadonlyArray<{ number: string; photo: string }>, convert = toJpegDataUrl): Promise<PhotosZip> {
  const files: Array<{ name: string; data: Uint8Array }> = [];
  const skipped: string[] = [];
  for (const p of photos) {
    const bytes = await jpegBytes(p.photo, convert);
    if (bytes) files.push({ name: photoFileName(p.number), data: bytes });
    else skipped.push(p.number);
  }
  return { zip: zipStore(files), files: files.length, skipped };
}

export function downloadBytes(filename: string, bytes: Uint8Array<ArrayBuffer>, type: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
