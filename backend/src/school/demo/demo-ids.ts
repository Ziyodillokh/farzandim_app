// «Namuna maktabi» (TZ P23) yozuvlarining barqaror identifikatorlari: har tungi tiklashda bir xil UUID chiqadi — ilova
// keshi, tekshiruvchining ochiq ekrani va havolalar tiklashdan keyin ham shu yozuvga tushadi.

import { createHash } from 'node:crypto';

const NAMESPACE = 'parvoz-demo-school/v1';

/** Kalitdan deterministik UUID (v4 ko'rinishida; `@db.Uuid` bo'lmagan ustunlar uchun ham yaroqli). */
export function demoId(key: string): string {
  const hex = createHash('sha256').update(`${NAMESPACE}:${key}`).digest('hex');
  const variant = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
