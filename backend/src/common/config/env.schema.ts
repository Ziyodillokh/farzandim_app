import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('127.0.0.1'),
  LOG_LEVEL: z.string().default('info'),

  CORS_ORIGINS: z.string().default('https://farzandimedu.uz'),

  DATABASE_URL: z.string().url(),

  TELEGRAM_BOT_TOKEN: z.string().min(40),
  TELEGRAM_BOT_USERNAME: z.string().min(3),

  // Support chat → Telegram guruh ko'prigi (ixtiyoriy — yo'q bo'lsa bot
  // o'chiq, chat faqat saqlanadi). SUPPORT_CHAT_ID — operatorlar guruhi.
  TELEGRAM_BOT_TOKEN_SUPPORT: z.string().min(40).optional(),
  TELEGRAM_BOT_USERNAME_SUPPORT: z.string().min(3).optional(),
  SUPPORT_CHAT_ID: z.string().min(1).optional(),
  // Tashqaridan ochiladigan API bazasi (masalan https://test.farzandimedu.uz/api)
  // — Telegram'dagi biriktirma havolalari uchun. Yo'q bo'lsa havola qo'yilmaydi.
  PUBLIC_API_URL: z.string().url().optional(),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES: z.string().default('15m'),
  JWT_REFRESH_EXPIRES: z.string().default('30d'),

  // Maktab paneli JWT kaliti (ixtiyoriy — yo'q bo'lsa JWT_ACCESS_SECRET'dan
  // hosila olinadi; audience boshqa bo'lgani uchun tokenlar aralashmaydi).
  SCHOOL_JWT_SECRET: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().min(32).optional(),
  ),
  // Maktab: bolaning xom javoblari va murojaatlarini shifrlash kaliti
  // (AES-256-GCM, 32 bayt base64). Boshqa kalitdan hosila OLINMAYDI —
  // JWT kaliti almashsa ma'lumot yo'qolmasin. Yo'q bo'lsa Bola ovozi va
  // psixologik testlar yozuvi 503 beradi (qolgan maktab funksiyalari ishlaydi).
  SCHOOL_DATA_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z
      .string()
      .refine((v) => Buffer.from(v, 'base64').length === 32, 'SCHOOL_DATA_KEY: 32 bayt (base64)')
      .optional(),
  ),

  ADMIN_JWT_ACCESS_SECRET: z.string().min(32),
  ADMIN_JWT_REFRESH_SECRET: z.string().min(32),
  ADMIN_JWT_ACCESS_EXPIRES: z.string().default('15m'),
  ADMIN_JWT_REFRESH_EXPIRES: z.string().default('30d'),

  MINIO_ENDPOINT: z.string().url(),
  MINIO_ACCESS_KEY: z.string().min(3),
  MINIO_SECRET_KEY: z.string().min(8),
  MINIO_PUBLIC_URL: z.string().url(),

  FIREBASE_SERVICE_ACCOUNT_BASE64: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),

  // AI hamroh (Faro) — Anthropic Claude API kaliti. Ixtiyoriy: yo'q bo'lsa
  // AI o'chiq (xavfsiz fallback), boshqa funksiyalar ishlayveradi. Kalit
  // FAQAT serverda — hech qachon client'ga yuborilmaydi (#64/#65).
  ANTHROPIC_API_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),

  PUBLIC_BASE_URL: z.string().url().default('https://farzandimedu.uz'),

  // Google Play / App Store reviewer'i uchun maxsus oila kodi (ixtiyoriy).
  // Shu kodga ega bola profili uchun "bir bola = bir qurilma" bloki chetlab
  // o'tiladi — reviewer istalgan qurilmadan qayta-qayta ulanadi, oldingi
  // qurilma UZILMAYDI (auth.service.ts childPair). Faqat ataylab yaratilgan
  // demo profil(lar) uchun ishlating, real foydalanuvchi kodini qo'ymang.
  // Vergul bilan bir nechta kod ham bo'ladi (helpers/review-family-codes.ts).
  PLAY_REVIEW_FAMILY_CODE: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().min(5).optional(),
  ),
  // Har do'konga ALOHIDA demo kod (masalan Apple uchun bittasi, Google uchun
  // boshqasi) — vergul bilan: "12345,67890". PLAY_REVIEW_FAMILY_CODE bilan
  // birlashtiriladi. Bir do'kon tekshiruvchisi ikkinchisini uzib qo'ymasin.
  // ⚠️ Ataylab qat'iy tekshirilmaydi: env xatosi BUTUN backendni yiqitardi
  // (PLAY_REVIEW_PARENT_EMAIL 2026-08-24). 5 belgili bo'lmagan qiymatlar
  // shunchaki e'tiborsiz qoldiriladi.
  APP_REVIEW_FAMILY_CODES: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),

  // Fastify `trustProxy` (helpers/trust-proxy.ts). Bo'sh = 'loopback' —
  // faqat shu serverdagi nginx'ga ishoniladi. 'true' QO'YMANG: X-Forwarded-For
  // soxtalashtirilib rate-limit va IP allowlist chetlab o'tiladi.
  TRUST_PROXY: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),

  // Bola rasmi proksisi (`GET /children/:id/avatar/image`) uchun ESKI
  // ochiq (auth'siz) rejim. Standart — YOQIQ: chiqarilgan ilovalar rasmni
  // token'siz yuklaydi, yopilsa hamma joyda rasmlar yo'qoladi. Reyting endi
  // boshqa bolalar childId'sini bermaydi (enumeratsiya yopiq). Barcha
  // ilovalar rasmni token/imzo bilan yuklaydigan bo'lgach 'false' qiling —
  // shunda faqat oila token'i yoki imzolangan havola qabul qilinadi
  // (App Store audit F17).
  CHILD_AVATAR_PUBLIC_LEGACY: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.enum(['true', 'false']).optional(),
  ),

  // OTA-ONA ilovasi uchun reviewer akkaunti (ixtiyoriy). Shu email'li
  // foydalanuvchiga "2 qurilma" limiti QO'LLANMAYDI — aks holda tekshiruvchi
  // 3-qurilma bo'lib 409 oladi va "ruxsat so'rash" ekranida qotib qoladi
  // (auth.service.ts enforceParentDeviceLimit). Faqat ataylab yaratilgan
  // demo akkaunt email'ini qo'ying.
  // ⚠️ Qiymat IDENTIFIKATOR: email YOKI +998 telefon raqami (demo akkaunt
  // qanday ro'yxatdan o'tgan bo'lsa). 2026-08-24 gacha faqat .email()
  // tekshiruvi bor edi — telefon qiymati qo'yilganda BUTUN BACKEND
  // yiqilardi (env validatsiyasi startup'da throw qiladi). Auth'dagi
  // solishtirish mantiqiga mos: email yoki telefon.
  PLAY_REVIEW_PARENT_EMAIL: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z
      .string()
      .refine(
        (v) => /^\+?[0-9]{7,15}$/.test(v) || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v),
        'email yoki +998... telefon raqami bo\'lishi kerak',
      )
      .optional(),
  ),

  PAYME_MERCHANT_ID: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  PAYME_MERCHANT_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  // Default (jonli) https://checkout.paycom.uz — o'zgartirmang. checkout.test.paycom.uz
  // faqat sandbox'da ro'yxatdan o'tgan ALOHIDA kassa uchun; bizning kassa u yerda yo'q.
  PAYME_CHECKOUT_URL: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().url().default('https://checkout.paycom.uz'),
  ),
  // Payme kassasida sozlangan "account" maydoni nomi (checkout `ac.<nom>`,
  // webhook `params.account.<nom>`). Kassa hodim tomonidan yaratiladi —
  // nomi `payment_id` bo'lmasa shu yerda o'zgartiriladi (kod tegilmaydi).
  PAYME_ACCOUNT_FIELD: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().min(1).default('payment_id'),
  ),

  CLICK_SERVICE_ID: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  CLICK_MERCHANT_ID: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  CLICK_SECRET_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  CLICK_MERCHANT_USER_ID: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  CLICK_CHECKOUT_URL: z
    .string()
    .url()
    .default('https://my.click.uz/services/pay'),

  UZUM_MERCHANT_SERVICE_ID: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  UZUM_SECRET_KEY: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  UZUM_API_BASE: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().url().optional(),
  ),

  // ── Payme fiskalizatsiya (soliq cheki) ────────────────────────────
  // Payme talabi: `CheckPerformTransaction` javobida `detail.items[]`
  // qaytarilishi kerak, aks holda chek soliq oborotida ko'rinmaydi.
  // MXIK (ИКПУ) kodi tasnif.soliq.uz dan olinadi; `package_code` MXIK'ga
  // bog'langan o'lchov birligi. Bo'sh bo'lsa `detail` UMUMAN qo'shilmaydi
  // (eski xatti-harakat) — noto'g'ri kod bilan chek yuborilmasin.
  PAYME_FISCAL_MXIK: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  PAYME_FISCAL_PACKAGE_CODE: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  // QQS foizi (0 = QQS to'lovchisi emas). Standart O'zbekistonda 12.
  PAYME_FISCAL_VAT_PERCENT: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.coerce.number().int().min(0).max(100).default(0),
  ),

  // ── Uzum MERCHANT API (yuqoridagi UZUM_* dan BOSHQA integratsiya) ──
  // Yuqoridagilar: biz Uzum'ga checkout URL yasaymiz (hozir o'chirilgan).
  // Quyidagilar: UZUM BIZGA so'rov yuboradi (check/create/confirm/reverse/
  // status). Login/parol BIZ tomonimizdan belgilanadi va Uzum'ga beriladi;
  // serviceId dastlab biz beramiz, test tugagach Uzum o'zinikini beradi.
  // Bo'sh bo'lsa endpointlar 401 qaytaradi (xavfsiz — hech kim kira olmaydi).
  UZUM_MERCHANT_USERNAME: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  UZUM_MERCHANT_PASSWORD: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  // Uzum `serviceId`ni RAQAM sifatida yuboradi — solishtirish raqamli.
  UZUM_MERCHANT_API_SERVICE_ID: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.coerce.number().int().positive().optional(),
  ),

  PAYMENT_WEBHOOK_IPS: z.string().default(''),

  ESKIZ_EMAIL: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  ESKIZ_PASSWORD: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  ESKIZ_FROM: z.string().default('4546'),

  // ─── Email (nodemailer / SMTP) — ixtiyoriy ─────────────────────────
  // Email tasdiqlash kodi (SMS OTP'ning email varianti) shu SMTP orqali
  // yuboriladi. Gmail uchun: HOST=smtp.gmail.com, PORT=587, USER=<gmail>,
  // PASS=<16-belgili App Password>. Sozlanmagan bo'lsa email-OTP 503 beradi
  // (telefon orqali ro'yxatdan o'tish baribir ishlaydi).
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  SMTP_PASS: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  // Brend "Parvoz" (SMS shablonlari bilan bir xil). DIQQAT: server `.env`da
  // MAIL_FROM aniq berilgan bo'lsa, bu default ISHLAMAYDI — u yerda ham
  // qo'lda yangilash kerak.
  MAIL_FROM: z.string().default('Parvoz <no-reply@farzandimedu.uz>'),

  // ─── Google Sign In (ixtiyoriy) ────────────────────────────────────
  // Vergul bilan ajratilgan Google OAuth client ID'lar (Web/Android/iOS).
  // Backend `aud` (audience) shu ro'yxatdagi bittasi bo'lishini tekshiradi.
  // Bo'sh bo'lsa — /auth/google endpoint 503 qaytaradi (sozlanmagan).
  GOOGLE_CLIENT_IDS: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),

  // ─── Apple Sign In (ixtiyoriy) ─────────────────────────────────────
  // iOS bundle ID (com.farzandim.app) — bundle ID nativ Apple flow uchun aud bo'ladi.
  APPLE_BUNDLE_ID: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),
  // Service ID (com.farzandim.web) — Android/web OAuth flow uchun aud.
  APPLE_SERVICE_ID: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().optional(),
  ),

  // ─── Apple IAP / StoreKit 2 (JWS) tekshiruvi ───────────────────────
  // App Store Connect > Ilova > App Information > "Apple ID" (faqat raqam).
  // StoreKit 2 JWS'ini PRODUCTION muhitida tekshirish uchun MAJBURIY:
  // Apple kutubxonasi production verifier'ini bu qiymatsiz qurmaydi, ya'ni
  // u bo'lmasa TestFlight va App Store xaridlari tekshirilmaydi.
  APPLE_APP_APPLE_ID: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.coerce.number().int().positive().optional(),
  ),
  // Sertifikat bekor qilinganini Apple OCSP orqali ONLINE tekshirish.
  // Standart — yoqilgan (xavfsizroq). Server Apple'ga chiqa olmasa 'false'.
  APPLE_IAP_ONLINE_CHECKS: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.enum(['true', 'false']).optional(),
  ),

  // Panel 2FA (Q13): 'true' — direktor / admin / zavuch uchun majburiy, kirishda kod so'raladi. Sukut (yo'q yoki 'false') —
  // o'chiq: hamma login + parol bilan kiradi (egasi qarori 2026-12-14, pilot uchun vaqtincha).
  SCHOOL_WEB_TOTP_REQUIRED: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.enum(['true', 'false']).optional(),
  ),
  // «Namuna maktabi» (TZ P23): 'true' — demo maktab har kecha 03:20 (Toshkent) tiklanadi (yo'q bo'lsa yaratiladi).
  DEMO_SCHOOL_ENABLED: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.enum(['true', 'false']).optional(),
  ),
  // Do'kon tekshiruvchilari (app-review, play-review) paroli — faqat shu yerda (kodda va jurnalda yo'q). Yo'q bo'lsa
  // tekshiruvchi hisoblari parolsiz qoladi (kirib bo'lmaydi). Tekshiruvchilar 2FA siz kiradi (egasi qarori, faqat demo maktabda).
  DEMO_REVIEWER_PASSWORD: z.preprocess(
    (v) => (typeof v === 'string' && v.length === 0 ? undefined : v),
    z.string().min(12).optional(),
  ),
});

export type EnvConfig = z.infer<typeof envSchema>;

/**
 * Validate function for @nestjs/config ConfigModule.
 * Parses process.env through the Zod schema and returns the validated config.
 */
export function validate(config: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.safeParse(config);

  if (!parsed.success) {
    const formatted = parsed.error.format();
    console.error('Invalid environment variables:', formatted);
    throw new Error('Environment validation failed');
  }

  return parsed.data;
}
