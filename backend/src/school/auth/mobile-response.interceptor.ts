// Mobil javob himoyasi (TZ P06): «Parvoz Ustoz» (MOBILE sessiya) javobida hech qachon bo'lmasligi kerak bo'lgan
// kalit topilsa — javob yuborilmaydi (500 MOBILE_RESPONSE_BLOCKED, jurnalda yo'l va kalit). Bu oxirgi to'siq: asosiy
// himoya — `@MobileAllowed()` oq ro'yxati va har bir mobil yo'lning o'z ko'rinishi (DTO). Panel (WEB) javoblariga tegmaydi.

import { CallHandler, ExecutionContext, Injectable, InternalServerErrorException, Logger, NestInterceptor } from '@nestjs/common';
import { map, Observable } from 'rxjs';
import type { SchoolActor } from './school-actor';

/**
 * Telefonga hech qachon: sirlar, xeshlar, tokenlar, parollar, karta / kiosk kalitlari, karta chip UID'i (nusxa yasashga
 * yetadi), taklif kodlari, saqlash kalitlari, tug'ilgan sana, push tokenlari va qurilma kaliti. Solishtirish registr va
 * ajratgichlardan qat'i nazar (`cardKey` = `card_key` = `CARDKEY`). Telefon tokenlarni faqat `/auth/mobile/login|refresh|
 * activate` dan oladi — ular sessiyasiz (`schoolActor` yo'q), shuning uchun bu himoya ularga tegmaydi.
 */
const NEVER_ON_MOBILE_KEYS = [
  'cardKey',
  'uid',
  'kioskSecret',
  'kioskToken',
  'totpSecret',
  'totpLastStep',
  'otpauthUrl',
  'secret',
  'passwordHash',
  'password',
  'tempPassword',
  'temporaryPassword',
  'newPassword',
  'tokenHash',
  'previousTokenHash',
  'accessToken',
  'refreshToken',
  'inviteCode',
  'receiptKey',
  'birthDate',
  'pushToken',
  'fcmToken',
  'devicePublicKey',
  'authorization',
  'jwt',
  'apiKey',
];
/**
 * Shu bo'laklardan birini o'z ichiga olgan kalit ham — qiymati bo'sh bo'lmagan MATN bo'lsa (sirlar — matn):
 * `clientSecret: '…'` bloklanadi, `mustChangePassword: true` (bayroq) esa yo'q.
 */
const NEVER_ON_MOBILE_PARTS = ['secret', 'password', 'otpauth', 'token'];

/**
 * Qiymatdagi S3 / MinIO imzoli havola — saqlash ombori telefonga hech qachon to'g'ridan-to'g'ri ochilmaydi (rasm — backend
 * proksisi orqali). `?exp=&sig=` li o'z proksi havolalarimiz (uy ishi rasmlari) bu yerda TEKSHIRILMAYDI — ular telefonda
 * qonuniy.
 */
// Faqat havola ko'rinishidagi qiymat (oddiy matnda shu so'z uchrasa — javob to'silmaydi).
const SIGNED_URL_PATTERN = /^https?:\/\/\S*[?&]x-amz-signature=/i;
const isSignedStorageUrl = (value: unknown) => typeof value === 'string' && SIGNED_URL_PATTERN.test(value);

const normalizeKey = (key: string) => key.toLowerCase().replace(/[_-]/g, '');
const FORBIDDEN = new Set(NEVER_ON_MOBILE_KEYS.map(normalizeKey));

export function isNeverOnMobileKey(key: string, value: unknown): boolean {
  const normalized = normalizeKey(key);
  if (FORBIDDEN.has(normalized)) return true;
  return typeof value === 'string' && value.length > 0 && NEVER_ON_MOBILE_PARTS.some((part) => normalized.includes(part));
}

/** Juda katta / chuqur javobni cheksiz aylanmaslik uchun: undan katta tuzilma ham bloklanadi (xavfsiz tomonga). */
const MAX_NODES = 50_000;

/** JSON'ga kalit bermaydigan qiymatlar: ikkilik ma'lumot, oqim, fayl, Map / Set (`{}` bo'lib chiqadi). */
function isOpaque(node: object): boolean {
  return (
    Buffer.isBuffer(node) ||
    ArrayBuffer.isView(node) ||
    node instanceof ArrayBuffer ||
    node instanceof Map ||
    node instanceof Set ||
    typeof (node as { pipe?: unknown }).pipe === 'function' ||
    typeof (node as { getStream?: unknown }).getStream === 'function'
  );
}

/**
 * Javobdagi birinchi taqiqlangan kalit (yo'q bo'lsa — null); imzoli havola qiymati — o'sha kalit (massivda —
 * `<signed-url>`). Mijoz ko'radigan shaklda tekshiriladi (`toJSON`); iterativ — chuqur tuzilmada stek to'lmaydi.
 */
export function findNeverOnMobileKey(value: unknown): string | null {
  const stack: unknown[] = [value];
  let visited = 0;
  while (stack.length > 0) {
    let node = stack.pop();
    if (isSignedStorageUrl(node)) return '<signed-url>';
    if (node === null || typeof node !== 'object') continue;
    if (++visited > MAX_NODES) return '<too-large>';
    if (isOpaque(node)) continue;
    const toJSON = (node as { toJSON?: unknown }).toJSON;
    if (typeof toJSON === 'function') {
      node = (toJSON as () => unknown).call(node);
      if (node === null || typeof node !== 'object' || isOpaque(node)) continue;
    }
    if (Array.isArray(node)) {
      for (const item of node) stack.push(item);
      continue;
    }
    for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
      if (isNeverOnMobileKey(key, child) || isSignedStorageUrl(child)) return key;
      stack.push(child);
    }
  }
  return null;
}

@Injectable()
export class SchoolMobileResponseInterceptor implements NestInterceptor {
  private readonly logger = new Logger(SchoolMobileResponseInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{ method: string; url: string; schoolActor?: SchoolActor }>();
    if (req.schoolActor?.channel !== 'MOBILE') return next.handle();
    return next.handle().pipe(
      map((body: unknown) => {
        const key = findNeverOnMobileKey(body);
        if (key === null) return body;
        this.logger.error(`mobile response blocked: ${req.method} ${req.url} contains "${key}"`);
        throw new InternalServerErrorException({ code: 'MOBILE_RESPONSE_BLOCKED', message: 'Response blocked for the mobile app' });
      }),
    );
  }
}
