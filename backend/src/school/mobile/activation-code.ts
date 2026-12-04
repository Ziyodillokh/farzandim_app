// «Ilovaga ulash» kodi (TZ U01): 10 belgi, Crockford base32 alifbosi (0/O, 1/I/L adashmaydi). Birinchi 4 belgi — ochiq
// qidiruv kaliti (qaysi kodga urinilayotganini bilish va 5 urinish hisobi uchun), qolgan 6 — sir (bazada faqat HMAC).
// Qog'ozda `ABCD-EFG-HJK` ko'rinishida; QR — ilova ochadigan havola.

import { randomInt } from 'node:crypto';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LOOKUP_LENGTH = 4;
const SECRET_LENGTH = 6;
export const ACTIVATION_CODE_LENGTH = LOOKUP_LENGTH + SECRET_LENGTH;
/** Ilova QR'dan o'qiydigan havola (kamera bilan skanerlanganda ham ilovani ochadi). */
const QR_PREFIX = 'parvozustoz://activate?code=';

export type RandomInt = (max: number) => number;

/** Yangi kod (tekis, ajratgichsiz). */
export function generateActivationCode(random: RandomInt = randomInt): string {
  return Array.from({ length: ACTIVATION_CODE_LENGTH }, () => ALPHABET[random(ALPHABET.length)]).join('');
}

/**
 * Foydalanuvchi kiritgan kod → tekis shakl: katta harf, bo'sh joy va chiziqchasiz, O→0, I/L→1. Uzunligi yoki belgisi
 * noto'g'ri — `null`. QR havolasining o'zi berilsa ham qabul qilinadi.
 */
export function normalizeActivationCode(input: string): string | null {
  const raw = input.trim().startsWith(QR_PREFIX) ? input.trim().slice(QR_PREFIX.length) : input;
  const code = raw
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (code.length !== ACTIVATION_CODE_LENGTH || [...code].some((ch) => !ALPHABET.includes(ch))) return null;
  return code;
}

export function activationLookup(code: string): string {
  return code.slice(0, LOOKUP_LENGTH);
}

/** Qog'oz va ekran uchun: `ABCD-EFG-HJK`. */
export function formatActivationCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4, 7)}-${code.slice(7)}`;
}

export function activationQrPayload(code: string): string {
  return `${QR_PREFIX}${code}`;
}

/** HMAC kirishi (domen ajratilgan — boshqa `mac()` qiymatlari bilan aralashmaydi). */
export function activationMacInput(code: string): string {
  return `ustoz-activation/v1:${code}`;
}
