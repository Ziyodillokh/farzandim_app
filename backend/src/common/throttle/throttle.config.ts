import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerGenerateKeyFunction, ThrottlerOptions } from '@nestjs/throttler';

import { isReviewFamilyCode } from '../helpers/review-family-codes';

// ─────────────────────────────────────────────────────────────────────
// Nomli rate-limit'lar — YAGONA manba (AppModule `ThrottlerModule.forRoot`).
// ─────────────────────────────────────────────────────────────────────
//
// ⚠️ ThrottlerGuard ro'yxatdan o'tgan BARCHA nomli limitlarni har bir
// himoyalangan route'ga qo'llaydi (faqat `@SkipThrottle` bilan o'chiriladi).
// Shu sabab 2026-08-10 da `checkout` (5/10daq) limiti `child-pair`ga, keyin
// esa `adminLogin` (5/10daq) ham `child-pair`ga tushib, reviewer 5-urinishdan
// keyin 429 olardi (App Store audit F8). Endi har limit FAQAT o'zi `@Throttle`
// bilan e'lon qilingan route'da ishlaydi (`skipIf` pastda) — yangi nomli limit
// qo'shilsa ham boshqa route'larga "sizib" o'tmaydi.

export const THROTTLER_NAMES = {
  childPair: 'childPair',
  childPairCode: 'childPairCode',
  checkout: 'checkout',
  adminLogin: 'adminLogin',
  schoolLogin: 'schoolLogin',
  schoolLink: 'schoolLink',
  dataDeletion: 'dataDeletion',
  childRecoveryLogin: 'childRecoveryLogin',
  childRecoveryIp: 'childRecoveryIp',
  childPasswordChange: 'childPasswordChange',
  childCredentialIssue: 'childCredentialIssue',
  schoolStaff: 'schoolStaff',
  schoolStaffWrite: 'schoolStaffWrite',
  schoolKiosk: 'schoolKiosk',
  schoolRefresh: 'schoolRefresh',
  schoolRefreshIp: 'schoolRefreshIp',
  schoolGatePair: 'schoolGatePair',
  schoolGate: 'schoolGate',
  schoolGateIp: 'schoolGateIp',
} as const;

const TEN_MINUTES_MS = 600_000;
const FIFTEEN_MINUTES_MS = 900_000;
const ONE_DAY_MS = 86_400_000;

/** child-pair: bitta (haqiqiy) IP'dan 10 daqiqada max urinishlar. */
export const CHILD_PAIR_IP_LIMIT = { limit: 20, ttl: TEN_MINUTES_MS };
/**
 * child-pair: bitta OILA KODIGA 10 daqiqada max urinishlar (IP'dan qat'i
 * nazar). IP'ni almashtirib bitta kodni bosib olishga va "ALREADY_PAIRED"
 * spam'iga qarshi; demo kodni bir nechta qurilmada ulash uchun yetarli.
 */
export const CHILD_PAIR_CODE_LIMIT = { limit: 10, ttl: TEN_MINUTES_MS };
/** Uzum IB anti-fraud talabi — foydalanuvchi boshiga (CheckoutThrottlerGuard). */
export const CHECKOUT_LIMIT = { limit: 5, ttl: TEN_MINUTES_MS };
/** Admin panel parolini brute-force qilishga qarshi (IP + email). */
export const ADMIN_LOGIN_LIMIT = { limit: 5, ttl: TEN_MINUTES_MS };
/**
 * Maktab paneli kirishi (IP bo'yicha). Bitta maktabda ko'p xodim bitta
 * IP (NAT) orqali kirishi mumkin — limit kengroq; hisob darajasida esa
 * ketma-ket xatolardan keyin vaqtincha bloklanadi (SchoolAuthService).
 */
export const SCHOOL_LOGIN_LIMIT = { limit: 30, ttl: TEN_MINUTES_MS };
/**
 * Ota-ona ilovasida maktab taklif kodini kiritish (IP bo'yicha, umumiy
 * so'rovlar). Bitta maktab Wi-Fi'sidan ko'p ota-ona kirishi mumkin — keng;
 * tanlab topishga qarshi asosiy himoya — faqat XATOLARni sanaydigan
 * foydalanuvchi / IP limiti (`ParentLinksService`) va 8 belgili kod.
 */
export const SCHOOL_LINK_LIMIT = { limit: 30, ttl: TEN_MINUTES_MS };

/**
 * Bola ma'lumotlarini o'chirish so'rovi (Men I09): foydalanuvchi boshiga (UserThrottlerGuard) sutkada
 * 3 ta so'rov — takroriy (idempotent) javoblar ham hisobga olinadi. Faqat shu route'da `@Throttle` bilan e'lon qilingan.
 */
export const DATA_DELETION_LIMIT = { limit: 3, ttl: ONE_DAY_MS };

// Bola kirishi (child-login / child-setup) uchun IP limiti bu yerda EMAS: u faqat XATO urinishlarni sanaydi (10 daqiqada 30 ta,
// muvaffaqiyatli kirish limitni yemaydi) va `modules/child-auth/child-ip-limits.ts` da. Hisob darajasidagi himoya alohida:
// 15 daqiqada 5 xato -> blok (`ChildLoginService`).

/** Kirish maʼlumotlarini tiklash so'rovi: bitta LOGIN (matn, mavjudligidan qat'i nazar) uchun sutkada 3 ta. */
export const CHILD_RECOVERY_LOGIN_LIMIT = { limit: 3, ttl: ONE_DAY_MS };
/**
 * Bola parolini almashtirish (`POST /auth/child/password`): foydalanuvchi boshiga 15 daqiqada 10 ta. O'g'irlangan access token
 * bilan joriy parolni parallel taxmin qilib bo'lmasin (har urinish bcrypt) — blok hisobi alohida (`ChildLoginAttempts`).
 */
export const CHILD_PASSWORD_CHANGE_LIMIT = { limit: 10, ttl: FIFTEEN_MINUTES_MS };
/** Ota-onaning bola kirish maʼlumotini berishi / tiklashi: foydalanuvchi boshiga 10 daqiqada 20 ta (loginlarni sinab ko'rishga qarshi). */
export const CHILD_CREDENTIAL_ISSUE_LIMIT = { limit: 20, ttl: TEN_MINUTES_MS };

/** Kirish maʼlumotlarini tiklash so'rovi: bitta IP'dan sutkada 30 ta (maktab Wi-Fi'si ortidagi ko'p bola). */
export const CHILD_RECOVERY_IP_LIMIT = { limit: 30, ttl: ONE_DAY_MS };

// ── Maktab xodimi (TZ P07): IP emas, XODIM bo'yicha — maktab bitta NAT ortida. `@SchoolAuth()` har bir xodim
// yo'liga qo'yadi; o'g'irlangan token (ayniqsa mobil) bilan ommaviy yozish / skript cheklanadi.
const ONE_MINUTE_MS = 60_000;
/** Barcha so'rovlar (panel 30 soniyada yangilanadi, jadval va ro'yxatlar) — odam uchun yetarlicha keng. */
export const STAFF_REQUEST_LIMIT = { limit: 600, ttl: ONE_MINUTE_MS };
/** O'zgartiruvchi so'rovlar (GET emas): odam daqiqasiga 120 tadan ko'p amal qilmaydi (sinf bo'yicha belgilash ham). */
export const STAFF_WRITE_LIMIT = { limit: 120, ttl: ONE_MINUTE_MS };
/** Kirish nuqtasi (karta / QR): ertalabki oqim va oflayn navbatni bir yo'la yuborish — umumiy yozish limitidan tashqari. */
export const SCHOOL_KIOSK_LIMIT = { limit: 3000, ttl: ONE_MINUTE_MS };
/** Refresh — SESSIYA bo'yicha (cookie'dagi sessiya id; `SchoolRefreshThrottlerGuard`): maktab Wi-Fi'sidagi begona so'rovlar xodimni chiqarib yubormaydi. */
export const SCHOOL_REFRESH_LIMIT = { limit: 30, ttl: ONE_MINUTE_MS };
/** Refresh — IP bo'yicha keng chegara (tasodifiy sessiya id bilan bosib ketishga qarshi). */
export const SCHOOL_REFRESH_IP_LIMIT = { limit: 600, ttl: ONE_MINUTE_MS };
/** «Parvoz Gate» ulash kodi (IP bo'yicha): 8 belgili kodni tanlab topishga qarshi; o'rnatuvchi uchun yetarli. */
export const SCHOOL_GATE_PAIR_LIMIT = { limit: 20, ttl: TEN_MINUTES_MS };
/** «Parvoz Gate» qurilmasi (QURILMA bo'yicha): ertalabki oqim va oflayn navbatni bir yo'la yuborish — kiosk kabi. */
export const SCHOOL_GATE_LIMIT = { limit: 3000, ttl: ONE_MINUTE_MS };
/** «Parvoz Gate» — IP bo'yicha keng chegara, kalit tekshiruvidan OLDIN: soxta kalitlar oqimi bazaga yetmasin. */
export const SCHOOL_GATE_IP_LIMIT = { limit: 10_000, ttl: ONE_MINUTE_MS };

/**
 * Kalit — limit nomi + kuzatuvchi (xodim / sessiya), YO'LDAN QAT'I NAZAR: limit xodimning barcha yo'llari bo'yicha umumiy
 * (standart kalit `Controller-handler` ni qo'shadi — unda har yo'lga alohida 120 bo'lib qolardi).
 */
const acrossRoutes: ThrottlerGenerateKeyFunction = (_context, tracker, name) => `${name}:${tracker}`;
const ipTracker = (req: Record<string, any>) => `ip:${String(req.ip ?? 'unknown')}`;

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const isReadRequest = (context: ExecutionContext) =>
  READ_METHODS.has(String(context.switchToHttp().getRequest<{ method?: string }>()?.method ?? '').toUpperCase());

const THROTTLER_LIMIT_KEY = 'THROTTLER:LIMIT';
const reflector = new Reflector();

/** Route (handler yoki controller) shu nomli limitni `@Throttle` bilan e'lon qilganmi. */
export function isThrottlerDeclared(
  context: ExecutionContext,
  name: string,
): boolean {
  const declared = reflector.getAllAndOverride<unknown>(
    THROTTLER_LIMIT_KEY + name,
    [context.getHandler(), context.getClass()],
  );
  return declared !== undefined;
}

/** child-pair body'sidagi oila kodi bo'yicha kuzatuv (bo'lmasa IP). */
export function familyCodeTracker(req: Record<string, any>): string {
  const raw = (req as { body?: { familyCode?: unknown } }).body?.familyCode;
  const code = typeof raw === 'string' ? raw.trim().slice(0, 16) : '';
  return code ? `family:${code}` : `ip:${String(req.ip ?? 'unknown')}`;
}

/**
 * Tiklash so'rovi tanasidagi login bo'yicha kuzatuv (bo'lmasa IP). Login MATNI sanaladi — u mavjudmi yoki
 * yo'qligidan qat'i nazar, shuning uchun 429 login mavjudligini fosh qilmaydi.
 */
export function loginTracker(req: Record<string, any>): string {
  const raw = (req as { body?: { login?: unknown } }).body?.login;
  const login = typeof raw === 'string' ? raw.trim().toLowerCase().slice(0, 64) : '';
  return login ? `login:${login}` : `ip:${String(req.ip ?? 'unknown')}`;
}

function onlyWhereDeclared(name: string): ThrottlerOptions['skipIf'] {
  return (context: ExecutionContext) => !isThrottlerDeclared(context, name);
}

/**
 * Do'kon tekshiruvchisining demo kodi per-code limitdan ozod: aks holda
 * begona kimdir shu kod bilan 10 ta so'rov yuborib, reviewer'ni 10 daqiqaga
 * bloklab qo'yishi mumkin edi. IP bo'yicha limit baribir ishlaydi.
 */
export function isReviewCodeRequest(context: ExecutionContext): boolean {
  const body = context.switchToHttp().getRequest<{ body?: { familyCode?: unknown } }>()?.body;
  const code = typeof body?.familyCode === 'string' ? body.familyCode.trim() : '';
  return code.length > 0 && isReviewFamilyCode(code);
}

export function buildThrottlers(): ThrottlerOptions[] {
  return [
    {
      name: THROTTLER_NAMES.childPair,
      ...CHILD_PAIR_IP_LIMIT,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.childPair),
    },
    {
      name: THROTTLER_NAMES.childPairCode,
      ...CHILD_PAIR_CODE_LIMIT,
      getTracker: familyCodeTracker,
      skipIf: (context: ExecutionContext) =>
        !isThrottlerDeclared(context, THROTTLER_NAMES.childPairCode) ||
        isReviewCodeRequest(context),
    },
    {
      name: THROTTLER_NAMES.checkout,
      ...CHECKOUT_LIMIT,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.checkout),
    },
    {
      name: THROTTLER_NAMES.adminLogin,
      ...ADMIN_LOGIN_LIMIT,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.adminLogin),
    },
    {
      name: THROTTLER_NAMES.schoolLogin,
      ...SCHOOL_LOGIN_LIMIT,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.schoolLogin),
    },
    {
      name: THROTTLER_NAMES.schoolLink,
      ...SCHOOL_LINK_LIMIT,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.schoolLink),
    },
    {
      name: THROTTLER_NAMES.dataDeletion,
      ...DATA_DELETION_LIMIT,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.dataDeletion),
    },
    {
      name: THROTTLER_NAMES.childRecoveryLogin,
      ...CHILD_RECOVERY_LOGIN_LIMIT,
      getTracker: loginTracker,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.childRecoveryLogin),
    },
    {
      name: THROTTLER_NAMES.childRecoveryIp,
      ...CHILD_RECOVERY_IP_LIMIT,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.childRecoveryIp),
    },
    {
      name: THROTTLER_NAMES.childPasswordChange,
      ...CHILD_PASSWORD_CHANGE_LIMIT,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.childPasswordChange),
    },
    {
      name: THROTTLER_NAMES.childCredentialIssue,
      ...CHILD_CREDENTIAL_ISSUE_LIMIT,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.childCredentialIssue),
    },
    // Kiosk va karta stansiyasi yo'llari faqat o'z limiti bilan — umumiy so'rov / yozish limitlariga kirmaydi.
    {
      name: THROTTLER_NAMES.schoolStaff,
      ...STAFF_REQUEST_LIMIT,
      generateKey: acrossRoutes,
      skipIf: (context: ExecutionContext) =>
        !isThrottlerDeclared(context, THROTTLER_NAMES.schoolStaff) || isThrottlerDeclared(context, THROTTLER_NAMES.schoolKiosk),
    },
    {
      name: THROTTLER_NAMES.schoolStaffWrite,
      ...STAFF_WRITE_LIMIT,
      generateKey: acrossRoutes,
      skipIf: (context: ExecutionContext) =>
        !isThrottlerDeclared(context, THROTTLER_NAMES.schoolStaffWrite) ||
        isReadRequest(context) ||
        isThrottlerDeclared(context, THROTTLER_NAMES.schoolKiosk),
    },
    {
      name: THROTTLER_NAMES.schoolKiosk,
      ...SCHOOL_KIOSK_LIMIT,
      generateKey: acrossRoutes,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.schoolKiosk),
    },
    {
      name: THROTTLER_NAMES.schoolRefresh,
      ...SCHOOL_REFRESH_LIMIT,
      generateKey: acrossRoutes,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.schoolRefresh),
    },
    {
      name: THROTTLER_NAMES.schoolRefreshIp,
      ...SCHOOL_REFRESH_IP_LIMIT,
      getTracker: ipTracker,
      generateKey: acrossRoutes,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.schoolRefreshIp),
    },
    {
      name: THROTTLER_NAMES.schoolGatePair,
      ...SCHOOL_GATE_PAIR_LIMIT,
      getTracker: ipTracker,
      generateKey: acrossRoutes,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.schoolGatePair),
    },
    {
      name: THROTTLER_NAMES.schoolGate,
      ...SCHOOL_GATE_LIMIT,
      generateKey: acrossRoutes,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.schoolGate),
    },
    {
      name: THROTTLER_NAMES.schoolGateIp,
      ...SCHOOL_GATE_IP_LIMIT,
      getTracker: ipTracker,
      generateKey: acrossRoutes,
      skipIf: onlyWhereDeclared(THROTTLER_NAMES.schoolGateIp),
    },
  ];
}
