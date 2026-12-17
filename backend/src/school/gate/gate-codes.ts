// «Parvoz Gate» — kirish nuqtasi qurilmasi (o'qigichlar ulangan doimiy yoqiq kompyuter) uchun sof yordamchilar:
// ulash kodi (panelda ko'rsatiladi, qurilmaga bir marta kiritiladi), qurilma kaliti va holati.

import { createHash, randomBytes, randomInt } from 'node:crypto';

/** Ulash kodi alifbosi: 0/O va 1/I adashmasin — ular yo'q. */
export const PAIR_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PAIR_CODE_LENGTH = 8;
/** Ulash kodi shuncha vaqt amal qiladi va bir marta ishlatiladi. */
export const PAIR_CODE_TTL_MS = 30 * 60_000;
/** Qurilma shuncha soniyada bir «tirikman» deydi. */
export const HEARTBEAT_SECONDS = 60;
/** Oxirgi aloqadan shuncha vaqt o'tmagan bo'lsa — «ishlayapti» (3 ta yurak urishi). */
export const ONLINE_WINDOW_MS = 3 * HEARTBEAT_SECONDS * 1_000;
/** Bitta maktabda ko'pi bilan shuncha kirish nuqtasi qurilmasi. */
export const MAX_GATE_DEVICES = 10;

const TOKEN_PREFIX = 'pgk_';
const TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^pgk_[A-Za-z0-9_-]{43}$/;

export type RandomInt = (max: number) => number;
export type GateState = 'PENDING' | 'ONLINE' | 'OFFLINE';

/** Yangi ulash kodi (tekis, chiziqchasiz). */
export function generatePairCode(random: RandomInt = randomInt): string {
  return Array.from({ length: PAIR_CODE_LENGTH }, () => PAIR_CODE_ALPHABET[random(PAIR_CODE_ALPHABET.length)]).join('');
}

/** Kiritilgan kod → tekis shakl (katta harf, bo'sh joy va chiziqchasiz). Uzunligi yoki belgisi noto'g'ri — `null`. */
export function normalizePairCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, '');
  if (code.length !== PAIR_CODE_LENGTH || [...code].some((ch) => !PAIR_CODE_ALPHABET.includes(ch))) return null;
  return code;
}

/** Ekran uchun: `ABCD-EFGH`. */
export function formatPairCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** Ulash kodi HMAC kirishi (domen ajratilgan — boshqa `mac()` qiymatlari bilan aralashmaydi). */
export function pairCodeMacInput(code: string): string {
  return `parvoz-gate/v1:pair:${code}`;
}

/** Qurilma kaliti: 256 bit tasodif — bazada faqat xeshi turadi, o'zi faqat qurilmada. */
export function generateDeviceToken(): string {
  return `${TOKEN_PREFIX}${randomBytes(TOKEN_BYTES).toString('base64url')}`;
}

export function isDeviceTokenShape(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}

/**
 * Kalit xeshi. Kalit 256 bit tasodif bo'lgani uchun oddiy SHA-256 yetarli (kalitli HMAC shart emas) —
 * `SCHOOL_DATA_KEY` almashtirilsa ham qurilmalarni qayta ulash kerak bo'lmaydi.
 */
export function deviceTokenHash(token: string): string {
  return createHash('sha256').update(`parvoz-gate/v1:token:${token}`).digest('hex');
}

/** Jurnaldagi o'qigich belgisi: qurilma + o'qigich — har o'qigichning «3 soniyada 2 karta» qoidasi alohida. */
export function gateKioskId(deviceId: string, reader: string): string {
  return `g:${deviceId.slice(0, 8)}:${reader}`;
}

export function gateState(device: { pairedAt: Date | null; lastSeenAt: Date | null }, now: Date): GateState {
  if (!device.pairedAt) return 'PENDING';
  if (device.lastSeenAt && now.getTime() - device.lastSeenAt.getTime() <= ONLINE_WINDOW_MS) return 'ONLINE';
  return 'OFFLINE';
}
