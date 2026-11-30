/**
 * QR'ni bosmaxona uchun faylga chiqarish: atrofida oq hoshiya (quiet zone), aniq kvadrat modullar.
 * `react-qr-code` chizgan `<svg viewBox="0 0 N N">` dan ishlaydi.
 */

/** ISO 18004: QR atrofida kamida 4 modul oq hoshiya bo'lishi kerak. */
export const QR_QUIET_MODULES = 4;
/** PNG o'lchami (px) — 300 dpi'da ~10 sm, kartadagi 18–25 mm QR uchun yetarli. */
export const QR_PNG_SIZE = 1200;

/** `<svg …viewBox="0 0 N N">…</svg>` → oq hoshiyali mustaqil SVG fayl matni. */
export function printableQrSvg(markup: string, quiet = QR_QUIET_MODULES): string {
  const viewBox = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(markup);
  const open = markup.indexOf('>', markup.indexOf('<svg'));
  const close = markup.lastIndexOf('</svg>');
  if (!viewBox || open < 0 || close < open) throw new Error('qr: unexpected svg markup');
  const n = Number(viewBox[1]);
  const full = n + quiet * 2;
  const inner = markup.slice(open + 1, close);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-quiet} ${-quiet} ${full} ${full}" width="${full * 10}" height="${full * 10}" shape-rendering="crispEdges">` +
    `<rect x="${-quiet}" y="${-quiet}" width="${full}" height="${full}" fill="#FFFFFF"/>${inner}</svg>`
  );
}

export function svgBlob(markup: string): Blob {
  return new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
}

/** SVG → PNG (brauzerda, canvas orqali), keskin modullar bilan. */
export async function svgToPngBlob(markup: string, size = QR_PNG_SIZE): Promise<Blob> {
  const url = URL.createObjectURL(svgBlob(markup));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('qr: image load failed'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('qr: no canvas');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('qr: png encode failed'))), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
