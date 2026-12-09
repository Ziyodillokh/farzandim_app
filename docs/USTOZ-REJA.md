# «Parvoz Ustoz» — qurish rejasi (5 bosqich)

Holat: 2026-12-04 · Asos: [konsepsiya va TZ](https://claude.ai/artifact/LrEztmDU3JTifFqig8in2M) (U/E/P/Q/R raqamlari shu hujjatdan), dizayn kanvasi `feat/ustoz-design` → `design/ustoz/` (1–4 qism).

O'qituvchi ilovasi 5 bosqichda quriladi. Har bosqich alohida PR'lar bilan tugaydi: testlar o'tgan, ko'rib chiqilgan, birlashtirilgan va
ishlab turgan natija bilan. Keyingi bosqich oldingisi yopilmaguncha boshlanmaydi. Server birinchi bo'ladi: ilova xavfsiz va to'g'ri vakolatli API
ustiga quriladi, aksincha emas.

| # | Bosqich | Natija (bosqich oxirida nima ishlaydi) | TZ ishlari | Egasidan kerak |
|---|---------|-----------------------------------------|------------|----------------|
| 1 | Xavfsizlik va vakolat poydevori | Server o'qituvchini xavfsiz kirita oladi; panelda «Dars yuklamasi» — kim qaysi sinfda qaysi fanni o'qitadi | P01–P08, P10, P14, P15 | — |
| 2 | Ilova poydevori va kirish | O'qituvchi ilovani o'rnatadi, QR bilan ulanadi, PIN/biometriya bilan kiradi; push keladi; ichki APK | P09, P11–P13, P17, P22, P24, P25, P27 | Dizayn 1-qism tasdig'i (G1) |
| 3 | O'qituvchining kundalik ishi (MVP-1) | «Bugun», «Xabarlar», «Uy ishi», «Sinflarim», sinf rahbari varaqlari; «Namuna maktabi»; 1-to'lqin pilotiga tayyor | P16, P18–P21, P23 | Dizayn 2-qism tasdig'i |
| 4 | Yo'qlama va «Sababli» (MVP-2) | Birinchi dars yo'qlamasi (SHADOW → ROLLCALL), sababli kelmaslik xabarnomalari; Parents va Growth relizlari | P29–P32 | Q02, dizayn 3-qism tasdig'i |
| 5 | «Rahbar» va reliz | Direktor/admin ilovada (RBAC, 2FA, step-up); do'konlarga reliz; ishlash va xavfsizlik auditi | U52–U62, P28, P39 | Dizayn 4-qism tasdig'i, Q12, Q13 |

Egasining Q01–Q16 qarorlari chiqmaguncha TZ'dagi «Tavsiya» javobi standart hisoblanadi (R10). 1-bosqichni hech bir qaror ushlab turmaydi.

## Arxitektura

### Server (mavjud NestJS + PostgreSQL)

Yangi server yo'q — Ustoz `/api/school` ning yangi mijozi. Qoidalar:

- **Vakolat — yagona manba.** Huquq faqat `SchoolTeachingAssignment` (sinf × fan × xodim) va aniq sinf rahbari bog'lanishidan keladi; dars jadvali
  huquq bermaydi. Har bir tekshiruv `allowedClassIds(actor, permission)` orqali — ruxsat parametri majburiy, shuning uchun har chaqiruv joyi
  qaysi huquqni tekshirayotgani ko'rinib turadi.
- **Mobil — oq ro'yxat.** Ilova faqat `@MobileAllowed()` belgili yo'llarni chaqira oladi, qolganlari `403 MOBILE_NOT_ALLOWED`. Manifest testi
  ro'yxatni qotiradi: yangi yo'l tasodifan mobilga ochilib qolmaydi.
- **Mobil DTO alohida.** Panel ko'rinishlari ilovaga berilmaydi: telefon, tug'ilgan sana, to'lov, psixologik va karta kaliti maydonlari mobil
  javoblarda bo'lmaydi (avtomatik test tekshiradi).
- **Yozish idempotent.** Har bir yozish so'rovi `Idempotency-Key` bilan (48 soatlik ombor) — internet uzilib qayta yuborilgan amal ikki marta
  bajarilmaydi.
- **Migratsiyalar faqat qo'shuvchi.** Ustun yoki jadval o'chirilmaydi, mavjud ma'lumot ko'chirib to'ldiriladi (backfill).
- Yangi modullar: `school/teaching` (yuklama), `school/mobile` (mobil sessiyalar, faollashtirish), `school/push` (xodim pushi va yetkazish
  dispetcheri).

### Ilova (Flutter)

Joylashuv — monorepo ildizida:

```
farzandim_teacher/            # «Parvoz Ustoz» ilovasi (com.farzandim.teacher)
  lib/
    main_dev.dart, main_prod.dart   # flavor kirish nuqtalari → bootstrap()
    app/                      # bootstrap, ProviderScope, router (rol bo'yicha qobiq), qulf, hayot sikli
    core/                     # flavor/env, xato turlari, log, l10n
    features/<feature>/
      domain/                 # o'zgarmas entity'lar (freezed), repozitoriy interfeysi
      data/                   # DTO (json_serializable), API manbasi, mahalliy kesh, repozitoriy
      presentation/           # ekranlar, vidjetlar, controller'lar (Riverpod Notifier)
packages/parvoz_core/         # API mijozi: token, imzolangan refresh, Idempotency-Key, qayta urinish, xato xaritasi;
                              # xavfsiz ombor, qurilma kaliti, push marshrutlash
packages/parvoz_glass/        # «Tungi shisha» dizayn tizimi: ranglar, tipografiya, oraliqlar, komponentlar, Phosphor Duotone
```

Tanlovlar va sabablari:

| Qatlam | Tanlov | Nega |
|--------|--------|------|
| Holat | Riverpod (generator bilan) | Parents va Growth bilan bir xil; test qilish oson, global holat yo'q |
| Modellar | freezed + json_serializable | O'zgarmas ob'ektlar, `copyWith`, qo'lda yozilgan parser xatolari yo'q |
| Navigatsiya | go_router, typed route'lar | Rol bo'yicha qobiq (o'qituvchi / sinf rahbari / rahbar) bitta `redirect`da; push'dan chuqur havola |
| Tarmoq | dio + parvoz_core interceptor'lari | Token, refresh, idempotentlik va xato xaritasi bitta joyda |
| Mahalliy ma'lumot | drift (SQLite), shifrlangan | Oflayn «Bugun» va qoralamalar; yo'qolgan telefonda ochiq ma'lumot yo'q |
| Xavfsizlik | flutter_secure_storage, local_auth, qurilma kaliti | Ilovaning o'z PIN/biometriyasi, masofadan tozalash (U03–U06) |
| iOS ishga tushishi | UIScene + AppDelegate'dagi FlutterEngine shabloni, so'zma-so'z | iOS 27 da qulash va yo'qolgan push'ning oldini oladi (R11) |

**«Qotmaydi» qoidalari** (har PR'da tekshiriladi):

1. Aylantiriladigan ro'yxatlarda jonli `BackdropFilter` yo'q — shisha effekti statik qatlam bilan chiziladi (arzon Android'da ham 60 fps).
2. Ro'yxatlar faqat `ListView.builder`/sliver; `const` vidjetlar; katta JSON (>50 KB) izolyatda o'qiladi.
3. Rasmlar o'lchamiga qarab keshlanadi (`cacheWidth`), xotira chegarasi bilan.
4. Profil rejimida kadr vaqti o'lchanadi: arzon Android qurilmada asosiy ekranlarda p90 ≤ 16 ms.
5. Tarmoq kutilayotganda UI bloklanmaydi: skelet, oflayn kesh, keyin yangilash.

**Sifat darvozasi** (birorta PR bularsiz birlashtirilmaydi):

- `flutter analyze --fatal-infos` (very_good_analysis), formatlash;
- unit + vidjet + golden (dizayn tizimi) testlari, domain/data qatlamida qamrov ≥ 80%;
- integratsiya testlari asosiy oqimlar uchun;
- server: jest + e2e (rol × vakolat × boshqa sinf/maktab → 403 matritsasi); panel: vitest + Playwright;
- kod ko'rib chiqish agenti, topilgan CRITICAL/HIGH tuzatilmaguncha birlashtirilmaydi;
- AAB faqat CI'da imzolanadi.

## Bosqichlar batafsil

### 1-bosqich — Xavfsizlik va vakolat poydevori (server + panel)

Holat:

| PR | Ishlar | Holat |
|----|--------|-------|
| #51 | P01–P05, P07, P10 | birlashtirildi, ishlab turibdi (2026-12-03) |
| #52 | P06 | birlashtirildi, ishlab turibdi (2026-12-04) |
| #53, #54 | P14, P15, «Dars yuklamasi» | birlashtirildi, ishlab turibdi (2026-12-04) |
| #55 | P08 — AT-S4 matritsasi, `ustoz` demo hisobi | birlashtirildi, ishlab turibdi (2026-12-04) |

1-bosqich yopildi (2026-12-04).

P09 (`hasAccount` QR orqali faollashganlarni ham sanaydi) 2-bosqichga ko'chdi: u P12 (QR faollashtirish) bilan birga ma'noga ega.

PR'lar:

1. **Xavfsizlik tuzatishlari:** P01 (`GET /info` va auditdan `cardKey`/`publicPage` — ko'rinish oq ro'yxatga o'tadi), P02 (`totpSecret`
   shifrlanadi, kodni qayta ishlatishdan himoya), P03 (topshiriqni faqat muallif tahrirlaydi/o'chiradi, yumshoq o'chirish), P04 (karta tegishi
   `EXCUSED`ni bosib ketmaydi, ziddiyat ochiladi), P05 (`RETURNED`da izoh majburiy), P07 (xodim so'rovlariga throttler), P10 (`Idempotency-Key`
   ombori).
2. **Mobil darvoza:** P06 — sessiyada `channel` (WEB / MOBILE); MOBILE sessiya faqat `@MobileAllowed()` yo'llarga kiradi
   (boshqasi 403 `MOBILE_NOT_ALLOWED`); mobil yo'llar ro'yxati `backend/src/school/auth/mobile-routes.ts` da qotirilgan va
   test har bir yo'lning himoyasi va ruxsatini tekshiradi; psixologik testlar, rivojlanish va g'amxo'rlik bo'limlari mobilga
   hech qachon ochilmaydi; mobil javobda sir, kalit va tug'ilgan sana bo'lsa — javob bloklanadi. Har bir mobil yo'lning
   o'z ko'rinishi (DTO) o'sha yo'l bilan birga keladi (2–5-bosqichlar).
3. **Vakolat modeli:** P14 — `SchoolTeachingAssignment`, sinf rahbari bog'lanishi, `allowedClassIds(actor, perm)` (barcha chaqiruv joylari),
   `SchoolStaffClass`dan backfill, `/auth/me`da sinf bo'yicha huquqlar; P15 — yagona fanlar lug'ati; panelda «Dars yuklamasi».
4. **Tekshiruv matritsasi:** P08 — `TEACHER` demo hisobi, AT-S4 e2e matritsasi, panel Playwright'iga qo'shiladi.

Qabul: barcha e2e yashil; mobil javoblarda maxfiy maydon yo'qligini test tasdiqlaydi; panelning mavjud funksiyalari o'zgarmagan (regressiya yo'q).

### 2-bosqich — Ilova poydevori va kirish

Holat (server qismi dizayn tasdig'ini kutmaydi; ilova ekranlari — G1 dan keyin):

| PR | Ishlar | Holat |
|----|--------|-------|
| #56 | P11 — mobil sessiyalar: zaxira kirish, qurilma kaliti bilan imzolangan refresh, rotatsiya tuzatmasi, bitta telefon, «Qurilmalarim», «Ilovadan chiqarish», telefonda huquq faqat vakolatdan. Shartnoma: `docs/USTOZ-AUTH-API.md` | birlashtirildi (2026-12-04) |
| #57 | P13 — panelda 2FA (QR + kod bilan yoqish, parol bilan o'chirish) va «Qurilmalarim» | birlashtirildi (2026-12-04) |
| #58 | P12 + P09 — bir martalik ulanish kodlari (72 / 24 soat, 5 urinish, HMAC), `POST /auth/mobile/activate`, panelda «Ilovaga ulash» (QR + chop etiladigan varaq), «Ilovada» belgisi; QR bilan ulangan parolsiz xodim ota-onalar kontaktlarida | birlashtirildi (2026-12-04) |
| #59 | P17 — xodim pushi: sessiyaga bog'langan FCM tokeni va xodim tili (`PUT /auth/mobile/push-token`), `StaffPushService.sendToStaff`, telefon chiqarilganda bir martalik `STAFF_SESSION_WIPE` (sessionId bilan); panel hisobini yaratish / o'chirish telefonga tegmaydi | birlashtirildi (2026-12-04) |
| #60 | P22a — `GET /mobile/config` (versiya manbasi `config/app-versions.json` → `teacher`), `X-App-Version` eski bo'lsa 426 `UPDATE_REQUIRED`, maktab bo'yicha o'chirish kaliti (admin panel, 403 `APP_DISABLED`), auditda kanal (PANEL / MOBILE / SYSTEM) va sessiya | birlashtirildi (2026-12-04) |
| #61 | P22b — hisobni o'chirish so'rovi (U08, `POST /auth/deletion-request`): darhol faolsiz, barcha sessiyalar yopiladi, direktorga xabar, ro'yxatda belgi; 30 kun ichida qayta faollashtirish bekor qiladi; keyin tungi anonimlashtirish («Sobiq xodim»); panel profilida «Hisobni o'chirish» | birlashtirildi (2026-12-04) |
| #62 | P24a — `packages/parvoz_core` (Flutter plagin): `ApiClient` (token, 401 da bitta refresh, `Idempotency-Key`, `X-App-Version`, yagona `ApiFailure`), `SessionManager` (kod / zaxira kirish, imzolangan refresh — single-flight, `REPLAY` / `CLOCK_SKEW`, kech kelgan javob saqlanmaydi, tozalash), qurilma kaliti (Android Keystore / StrongBox, iOS Secure Enclave), `/mobile/config`, push marshrutlash (`STAFF_SESSION_WIPE` faqat joriy sessiyaga); lokal backend bilan kontrakt testi | birlashtirildi (2026-12-05) |
| #63 | P25a — `farzandim_teacher` ilova qobig'i (dizaynga bog'liq bo'lmagan qismi): `com.farzandim.teacher`, Android flavor'lari (dev / prod), iOS 16+ va `feat/growth-v5` dagi UIScene + AppDelegate dvigateli shabloni so'zma-so'z (`tool/check_ios_launch.sh`, CI); `bootstrap()` — `parvoz_core`, birinchi ishga tushishda Keychain tozalash, `restore()`; darvoza (ulangan / to'siq / yangilash) va router; oldingi planga qaytishda tekshiruv; zaxira nusxa o'chirilgan; vaqtinchalik ekranlar (ulanish kodi, to'siq, yangilash, bosh sahifa) — G1 dan keyin almashtiriladi | birlashtirildi (2026-12-05) |
| #64 | P25b (push) — Firebase `farzandim-mvp` da `com.farzandim.teacher` va `.dev` Android ilovalari; `PushController`: FCM tokeni ulanishda, ishga tushishda va token almashganda joriy sessiyaga yoziladi; oldingi plandagi va fondagi (`onBackgroundPush`) `STAFF_SESSION_WIPE` faqat joriy sessiyaga tegishli bo'lsa tozalaydi; iOS push — Apple App ID va APNs kalitidan keyin | birlashtirildi (2026-12-05) |
| #65 | P25c — QR havolasi `parvozustoz://activate?code=…` (Android intent-filter, iOS URL scheme; kod faqat maydonga qo'yiladi, «Ulanish» ni xodim bosadi, ulangan telefonda havola e'tiborsiz); zaxira kirish (U02: maktab kodi, login, parol, server so'rasa 2FA); «Profil»: «Qurilmalarim» (boshqa qurilmani chiqarish), «Ilovadan chiqish», «Hisobni o'chirish» (U08; direktor / psixolog — 409, operator orqali). Vaqtinchalik ekranlar | birlashtirildi (2026-12-05) |
| #66 | P25d-1 — ilova qulfi (U04, E05): ulangandan keyin 6 xonali PIN (oson PIN rad), noldan ochilganda va fonda 5 daqiqadan keyin qulf (devor + monoton soat; soat orqaga surilsa ham qulf); PIN xeshi PBKDF2-HMAC-SHA256 (100 000 iteratsiya, isolate) Keychain / Keystore'da; urinish tekshiruvdan oldin yoziladi; 10-xato — sessiya serverda yopiladi (`SessionEndReason.lockFailed`) va telefon tozalanadi; «PIN kodni unutdim»; hisobni o'chirish va PIN almashtirishdan oldin PIN qayta so'raladi; qulf yozuvi tozalash qadamida (fon isolate'da ham). Qulf — ilova ustidagi qatlam: ochilgandan keyin xodim o'sha joyiga qaytadi. Xavfsiz tomon: sessiya bor-u, qulf yozuvi yo'q yoki buzilgan — telefon tozalanadi (PIN o'rnatish faqat yangi ulanishda — «PIN kutilmoqda» belgisi); ilova faol bo'lmaganda yopqich, Android 13+ da ilovalar ro'yxati rasmi o'chiq. Cheklov: 10-xato oflayn bo'lsa, serverdagi sessiya muddati bilan tugaydi (qurilma kaliti o'chgan — uni ishlatib bo'lmaydi) | birlashtirildi (2026-12-05) |
| #67 | P25d-2 — kuchli biometriya (U04): `parvoz_core` da o'z native qismi — Android `BiometricPrompt` faqat `BIOMETRIC_STRONG` + Keystore AES kaliti (`CryptoObject`, yangi barmoq izi qo'shilsa bekor; Android 9 dan eskisida — faqat PIN), iOS Keychain `.biometryCurrentSet` (Face ID / Touch ID, qurilma parolisiz). PIN o'rnatilgandan keyin taklif, Profilda yoqish (avval PIN tasdig'i) / o'chirish, qulf ekranida o'zi chiqadi, hisobni o'chirishni biometriya bilan tasdiqlash; ro'yxat o'zgarsa — biometriya o'chadi, PIN; urinishlar tugagan bo'lsa biometriya ham ochmaydi; kalit tozalash qadamida. Ilova `FlutterFragmentActivity` | birlashtirildi (2026-12-05) |
| #68 | P27a — ichki APK CI'da (`ustoz-internal-apk.yml`): `main` ga har birlashtirishdan keyin (yoki qo'lda) dev flavor, haqiqiy server, push bilan; ICHKI kalit bilan imzolanadi (har yig'ilish eskisining ustiga o'rnatiladi; do'kon kaliti emas), imzo CI'da tekshiriladi; Actions sahifasida 30 kun. Secret'lar: `USTOZ_INTERNAL_KEYSTORE_B64`, `USTOZ_INTERNAL_KEYSTORE_PASSWORD`, `USTOZ_FIREBASE_DEV_JSON`. Kalit nusxasi — egasining Mac'ida `~/.parvoz-keys/` (repo'dan tashqarida) | birlashtirildi (2026-12-05) |
| keyingi | P24b — `parvoz_core` 5-bosqich serveriga: qayta tasdiq (U62) — `ApiClient.post(..., stepUp: true)` avval ilova bergan `StepUpPrompt` (P25d qulfi: PIN / kuchli biometrika), so'ng refresh imzolaydigan o'sha qurilma kaliti bilan `X-Step-Up: <ts>.<nonce>.<imzo>` (`parvoz-ustoz-step-up/v1`, yo'l — dio yuboradigan to'liq yo'l, query'siz, server soati bo'yicha); `403 STEP_UP_REQUIRED` — qayta tasdiq va bitta qayta urinish, `403 STEP_UP_INVALID` + `serverTime` — soat tuzatiladi, yangi nonce bilan bitta qayta urinish (refresh'ga aralashmaydi), o'sha `Idempotency-Key`; 401 dan keyin o'sha sarlavha; oyna yo'q / bekor — `StepUpCancelledFailure`, so'rov yuborilmaydi. `StaffMe` (`/me`, `shells` TEACHER / LEADER), `activate(code, totp:)` (rahbar QR ulanishi), xato kodlari `MOBILE_LEADER_ONLY`, `STEP_UP_*`; ilovada xato matnlari. Unit (kanonik matn, sarlavha, qayta urinishlar, idempotentlik) + lokal backend bilan kontrakt testi (rahbar 2FA, `emergency/off` imzosiz — `STEP_UP_REQUIRED`, imzo bilan va 7 daqiqa soat farqi bilan o'tadi) | tekshiruvda |

P13 P12 dan oldinga o'tdi: ilovaga zaxira kirish (U02) vebda yoqilgan 2FA ni talab qiladi, panelda esa uni yoqish oynasi yo'q edi.

Ilova qobig'i (P25) uchun `parvoz_core` qo'yadigan majburiy qoidalar (P25a da bajarilgani — ✓):
- ✓ iOS: o'rnatilgandan keyingi birinchi ishga tushishda (SharedPreferences belgisi) Keychain'dagi sessiya va qurilma
  kalitini tozalash (`FirstLaunchGuard`).
- ✓ iOS: minimal versiya 16; Podfile `post_install` da barcha pod'lar uchun `IPHONEOS_DEPLOYMENT_TARGET` ko'tariladi.
- ✓ Android: `allowBackup=false`, `fullBackupContent=false`, `dataExtractionRules` — hech narsa zaxiralanmaydi.
- ✓ Har ishga tushish va oldingi planga qaytishda `session.restore()`. Fon isolate'ida ham xuddi shu tozalash qadamlari
  ro'yxatga olinadi (kesh, rasmlar) — push qo'shilganda (P25b).
- ✓ So'rov sarlavhalarini yozib oladigan interceptor yoki xatolar jurnali integratsiyasi yo'q (sarlavhada token bor).
- Rahbar rejimi (U52, U62): qulf tayyor bo'lgach `core.api.stepUpPrompt = (context) => <PIN / biometrika oynasi>`; server
  manifestidagi qayta tasdiqli yo'llar (docs/USTOZ-AUTH-API.md «Qayta tasdiq») `stepUp: true` bilan chaqiriladi; qobiq —
  `StaffMe.shells` (ikkalasi bo'lsa — rejim almashtirgich); rahbar QR ulanishi `401 TOTP_REQUIRED` dan keyin
  `session.activate(code, totp: …)`.

Push sozlamasi (Firebase) repoga kirmaydi (`.gitignore`: Firebase sozlamasi — sir): yig'ishda
`--dart-define-from-file=firebase/firebase.<dev|prod>.json` (lokal fayl; do'kon yig'ishida — CI secret'idan, P27).
Berilmasa push o'chiq; flavor mos kelmasa ishlatilmaydi.

Xavfsizlik auditi (2026-12-08, `docs/USTOZ-SECURITY-AUDIT.md`) dan keyin qayta tasdiq imzosi bilan yuboriladigan
yangi yo'llar (ilova ekranlari bosqichida): `POST /staff/:id/app-code`, `POST /attendance/early-exits/:id/decision`,
`POST /auth/deletion-request`.

Yangi push kanallari (ilova Android'da ro'yxatdan o'tkazadi, aks holda Android 8+ da past darajada ko'rinadi):
`ustoz_announcement` (R4b, rahbar e'loni), `ustoz_thread_escalated` (R4a).

Keyin: iOS push (Apple Developer'da `com.farzandim.teacher` App ID, Push capability va Firebase'ga APNs kaliti — egasining
qadami); shifrlangan kesh — kesh paydo bo'lganda (3-bosqich); qulf ekranlari dizayni — G1. iOS da yangi yuz / barmoq
izi qo'shilganda biometriya bekor bo'lishi (`.biometryCurrentSet`) haqiqiy iPhone'da tekshiriladi (simulyator yangi
identifikator yarata olmaydi) — TestFlight bilan. P25d-2: `local_auth` Android'da
har doim `BIOMETRIC_WEAK` ga ham ruxsat beradi (2D yuz ochish) — TZ «kuchli biometriya» talabini bajarmaydi; shuning
uchun `parvoz_core` da o'z native qismi: Android `BiometricPrompt(BIOMETRIC_STRONG)` + Keystore kaliti (barmoq izi
qo'shilsa bekor), iOS Keychain `.biometryCurrentSet`. «Hisobni o'chirish» dan oldin PIN qayta so'raladi (P25d-1) —
server MOBILE so'rovida parol talab qilmaydi va shu tekshiruvga tayanadi (`staff-deletion.service.ts`). Ilova keshi paydo
bo'lganda uning tozalash qadamlari `bootstrap()` dagi kabi fon ishlovchisida (`onBackgroundPush`) ham ro'yxatga olinadi.

- Server: P11 mobil sessiyalar (qurilma kaliti, imzolangan refresh, rotatsiya tuzatmasi, qurilmalar ro'yxati), P12 faollashtirish kodlari va
  panelda «Ilovaga ulash» varag'i, P13 panelda 2FA, P17 xodim pushi, P22 `/mobile/config` va hisobni o'chirish so'rovi.
- Ilova: `parvoz_core`, `parvoz_glass` (golden testlar bilan), ilova qobig'i (flavor'lar, UIScene shabloni, qulf, shifrlangan kesh,
  tozalash), CI (P27).
- Ekranlar: kirish (QR/kod, zaxira login, 2FA), qulf, «Profil» (qurilmalar, chiqish, hisobni o'chirish).

Qabul: haqiqiy Android telefonda QR bilan ulanish → push keladi → qurilmani paneldan bekor qilish ilovani tozalaydi; ichki test APK.

### 3-bosqich — O'qituvchining kundalik ishi (MVP-1)

- Server: P16 jadvalda o'qituvchi va `/me/today`, P18 yetkazish dispetcheri (sokin soatlar, keyingi tanaffus), P19 o'qilganlik holati,
  P20 topshiriqlar, P21 davomat (`expectedStatus`, erta ketish, ziddiyat pushlari), P23 «Namuna maktabi».
- Ekranlar: «Bugun» (E06), «Xabarlar» va suhbat (E09–E10), «Uy ishi» (E12–E16), «Sinflarim» va sinf rahbari varaqlari (E17–E22).

Qabul: TZ qabul testlari (AT-U07, AT-U17 va boshqalar); oflayn rejimda ochiladi; 1-to'lqin pilotiga tayyor.

Holat: 2026-12-06 da egasi 3-bosqichning SERVER qismini 2-bosqich yopilishini kutmasdan boshlashga ruxsat berdi (ilova
ekranlari baribir G1 ni kutadi). Tartib: P16 → P18 → P19 / P20 / P21; P23 alohida.

| PR | Ishlar | Holat |
|----|--------|-------|
| #69 | P16a — dars jadvalida darsning o'qituvchisi: faqat qo'lda bog'lash saqlanadi (`teacher_staff_id`, `teacher_pinned`); avtomatik — o'qishda sinfning faol dars yuklamalaridan (jadvaldagi ism → fanning aniq kaliti → keng to'plam, faqat bir ma'noli bo'lsa; «Sh.», «Oʻ.» bosh harflar); qo'lda bog'lash `PATCH /timetable/lessons/:id/teacher` (`teaching.manage`, faqat shu sinfda faol yuklamasi bor o'qituvchiga, haftalik saqlash bilan bir navbatda, jurnalda), haftalik saqlashda shu katakda (fan o'zgarmasa) qoladi; yuklama tugasa bog'lanish e'tiborsiz | birlashtirildi (2026-12-06) |
| #70 | P16b — `GET /me/today` (TZ U10): o'z darslari bugun (P16a bo'yicha unga tushgani, vaqti qo'ng'iroq jadvalidan, holati DONE / NOW / NEXT / LATER), qo'ng'iroq bosqichi, dam olish kuni (bayram / smenaning ish kuni emas), bitta navbat (o'qilmagan ota-ona suhbatlari, tekshiriladigan uy ishlari, erta ketish qarorlari — har biri ruxsat bo'lsagina, aks holda `null`), ma'lumot xatolari (yuklama bor, jadvalda darsi yo'q); `POST /me/data-issue` (U11) — direktor va admin lentasiga `TEACHER_DATA_ISSUE` (o'qituvchi, tur, sinf, kun bo'yicha bitta yozuv; izoh — 280 belgigacha); ikkalasi telefonda ham; panelda yangi bildirishnoma turi | birlashtirildi (2026-12-06) |
| #71 | P16c — panel «Dars jadvali»da darsning o'qituvchisi: katakda aniqlangan o'qituvchi (qo'lda — belgi bilan), katak oynasida «Ilovadagi o'qituvchi» (`teaching.manage`: avtomatik / sinf o'qituvchilaridan biri / o'qituvchisiz, darhol saqlanadi, hafta qoralamasiga tegmaydi; boshqalarga faqat holat), aniqlanmagan darslar soni ogohlantirishi; `GET` javobida sinf o'qituvchilari ro'yxati (`teachers`); avtomatik tanlovga 4-qadam — fan o'qituvchisi topilmasa sinfning yagona boshlang'ich (PRIMARY) o'qituvchisi; mock ham shu qoidalarda | birlashtirildi (2026-12-07) |
| #73 | P18a — xodim pushlarini yetkazish (U41–U43): maktab sokin soatlari (`GET/PUT /settings/notifications`, `settings.manage`, standart du–sh 19:00–07:30, yakshanba, bayramlar) va o'qituvchining o'z sozlamasi (`GET/PUT /me/notify-prefs`, telefonda ham: faqat sokin vaqt qo'shadi; shoshilinchga rozilik); navbat `SchoolStaffPushQueue` (takrorlar birlashadi) va har daqiqalik dispetcher: `NOW` ish vaqtida darhol, `NEXT_BREAK` joriy dars tugaganda, sokin vaqtdagilar ertalabki bitta yig'mada, kuniga ≤ 8 shoshilinch bo'lmagan push (ortig'i ertangi yig'maga), telefoni yo'q — tashlanadi; matnda faqat toifa va sinf, Androidda toifa kanali; 30 kunlik tozalash. Ishlab chiqaruvchilar — P19–P21 | birlashtirildi (2026-12-07) |
| #74 | P18b — panel «Sozlamalar → Sokin soatlar» kartasi (`settings.manage`): vaqtlar, yakshanba, bayramlar, standartga qaytarish | birlashtirildi (2026-12-07) |
| #75 | P19a — o'qilganlik serverda (U44): lentada `read`, `?since`, `POST /notifications/read` (`id` + `at`, ≤ 100) va `/read-all` — panel va ilova uchun umumiy (`school_notification_reads`, kalit `id@at`, `*` — hammasi); lenta va o'qish telefonda ham. Ota-ona xabari → o'qituvchiga push navbati (`PARENT_MESSAGE`, `NEXT_BREAK`, yozishma bo'yicha birlashadi). U17: xodim sokin vaqtda o'qisa, ota-ona «ko'rildi»ni sokin vaqt tugagach ko'radi (javob yozilsa — darhol); AT-U17 e2e | birlashtirildi (2026-12-07) |
| #76 | P19b — panel qo'ng'iroqchasi serverdagi `read` ga o'tdi (brauzer xotirasidagi holat olib tashlandi); mock ham | birlashtirildi (2026-12-07) |
| #77 | P20a — ilovadan uy ishi (U20–U22): `subjectKey` (dars yuklamasidagi fan; rahbar o'z sinfida va maktab miqyosidagi xodim — istalgan), muddat berilmasa — shu fanning keyingi darsi (bayram va dam olishsiz, bir necha sinfda — eng kechi); 1–4-sinflarga ilovadan faqat `School.primaryHomework` yoqilganda (403 `PRIMARY_HOMEWORK_OFF`; panel o'zgarmagan); `GET /learning/my-assignments` (sahifalangan, ishlar soni, `pendingReview`); `PATCH /learning/assignments/:id` (faqat muallif, jurnalda); telefonda: berish (AT-S4), o'chirish, ishlar ro'yxati va tekshirish — faqat o'z topshirig'i | birlashtirildi (2026-12-07) |
| #78 | P23a — «Namuna maktabi» (TZ P23, U05): `School.isDemo`, `SchoolStaff.storeReviewer`; deterministik demo maktab (kod `namuna`: 4 sinf, 10 xodim, 48 o'quvchi, vasiylar «+998 00 …», dars yuklamasi, du–sh jadval 08:30 dan, yozma uy ishlari va topshirilganlari) — `src/school/demo`; tiklash takror ishlaganda zarar qilmaydi (sxemadagi barcha `schoolId` jadvallari tozalanadi, xodimlar va tekshiruvchi sessiyalari saqlanadi), har kecha 03:20 (`DEMO_SCHOOL_ENABLED=true`), qo'lda `scripts/school/demo-school.ts`; tekshiruvchilar `app-review` / `play-review` (parol `DEMO_REVIEWER_PASSWORD`): bitta telefon qoidasidan va 2FA dan ozod (faqat demo maktabda), jurnalda belgilanadi; admin ro'yxatida `isDemo`; maktablararo yig'malar uchun `REAL_SCHOOL` | birlashtirildi, ishlab turibdi (2026-12-07); server env (`DEMO_SCHOOL_ENABLED`, `DEMO_REVIEWER_PASSWORD`) — egasi |
| #80 | P23b — admin «Maktablar»: ro'yxatda va maktab varag'ida «Namuna» belgisi, varaqda demo maktab izohi (har kecha tiklanadi, hisobotlarga kirmaydi) | birlashtirildi, ishlab turibdi (2026-12-07) |
| #81 | P20b — uy ishlari yig'masi (U24): yangi ish (birinchi topshirish yoki qaytarilgandan keyin) muallifga `HOMEWORK_SUBMITTED`, `AFTER_LESSONS`: kuniga bitta push «chiqarish paytida» — oxirgi dars tugagach (darssiz kun — 15:00) shu paytgacha yig'ilganlar; keyin kelganlar ertangi chiqarish paytini kutadi; dars paytida va sokin vaqtda hech qachon (ertalabki yig'maga ham tushmaydi), chegaraga kirmaydi; turli sinflardan bo'lsa matnda sinf yo'q; best-effort | birlashtirildi (2026-12-07) |
| #79 | P21a — ilovadan davomat (U29, U30, U32): `GET /attendance/classes/:id/today?order=waiting` («Kutilmoqda» yuqorida), `POST /attendance/mark` + `expectedStatus` (oraliqda karta tegilgan yoki boshqa xodim o'zgartirgan — 409 `STATUS_CHANGED` va joriy yozuv; yozish holat sharti bilan), telefondan tuzatish faqat bugun + oldingi 3 o'quv kuni (403 `MOBILE_DATE_LIMIT`, panelda cheklov yo'q), erta ketish: ro'yxat faqat bugungi va rahbar sinfi, `?classId`; qaror telefonda `confirm: true` (PIN / biometrika) va rad etish tayyor sabab bilan (`rejectReason`, ota-onaga ikkinchi qator), eski so'rov faqat panelda; 6 yo'l `MOBILE_ROUTES` va AT-S4 da | tekshiruvda |
| #82 | P20c — 1–4-sinflarda ilovadan uy ishi sozlamasi: `GET/PUT /school/info` da `primaryHomework` (`settings.manage`; faqat `{ primaryHomework }` — boshqa maydonlarga tegmaydi, profil bilan birga berilmasa — o'zgarmaydi; almashsa jurnalda alohida — `params.primaryHomework` on/off); panel «Sozlamalar»da «Boshlang'ich sinflarda uy ishi» kartasi (darhol saqlanadi, izoh: o'chiq — ilovada 1–4-sinflarga «Uy ishi» tugmasi yo'q, panel orqali berish o'zgarmaydi), mock ham shu qoidada | birlashtirildi (2026-12-07) |
| keyingi | P21b — davomat ziddiyatlari, pushlar va eskalatsiya (U31, U32, U42): `SchoolAttendanceConflict` — «Sababli» yoki xodim «Kelmadi» qo'ygan o'quvchi kartani tegizdi (NOW push sinf rahbariga), dars vaqtida chiqib ketdi (`STEPPED_OUT`, NEXT_BREAK; qaytsa — o'zi yopiladi, push bekor); tizim «kelmadi»si — ziddiyat emas; `GET /attendance/conflicts`, `POST /attendance/conflicts/:id/resolve` (tasdiqlash yoki tuzatish, `attendance.correct`, telefonda ham, AT-S4); erta ketish → sinf rahbariga push (≤ 45 daqiqa — NOW, aks holda NEXT_BREAK; o'zi yaratgan — yo'q), har daqiqalik cron kutilayotganini bir marta NOW ga ko'taradi (`escalatedAt`), qaror qilinsa — push navbatdan olinadi; `StaffPushQueueService.cancel()` | tekshiruvda |

### 4-bosqich — Yo'qlama va «Sababli» (MVP-2)

- Server: P29 yo'qlama mexanizmi (SHADOW → ROLLCALL, idempotent ommaviy tasdiq, o'rinbosarlar), P30 «Sababli» xabarnomalari.
- Ekranlar: «Yo'qlama», ziddiyatlar, «Sababli» (E23–E26).
- P31 Parents va P32 Growth relizlari (uy ishi tafsiloti, «Ustoz tasdiqladi», sababli kelmaslik formasi).

Qabul: SHADOW o'lchovi — 1 000 o'quvchi-kunga ≤ 1 soxta «kelmadi» (G4); AT-U35, AT-U39, AT-U40.

Egasi qarorlari (2026-12-09): Q02 — SHADOW→ROLLCALL, yo'qlama oynasi 20 daqiqa (maktab 15–30); Q03 — maktabga kirgan,
lekin darsda yo'q bola haqida ota-onaga 15 daqiqadan keyin; Q13 — direktor / admin uchun vebda 2FA majburiy (pilotdan
oldin). Server qismi ekranlar dizayn tasdig'ini kutmasdan.

Server rejasi:

Q13 bajarildi (`feat/ustoz-q13-web-2fa`): panelda 2FA yoqmagan direktor / admin kiradi, lekin faqat `/me`, parol
almashtirish va 2FA yoqish ochiq (qolgani `403 TOTP_SETUP_REQUIRED`, `/me` da `totpSetupRequired`), panelda majburiy
«2FA ni yoqing» ekrani; majburiy rolda 2FA ni o'zi o'chira olmaydi (`403 TOTP_REQUIRED`). Telefonga ta'sir yo'q. **Prod
ta'siri:** 2FA siz direktor va adminlar keyingi kirishda (yoki keyingi so'rovda) yoqishga majbur bo'ladi — hammaga, maktab
bayrog'isiz; pilot maktablarga cheklash kerak bo'lsa — egasi qarori. Muhitda `SCHOOL_WEB_TOTP_REQUIRED=false` — o'chiradi.

| PR | Ish | Holat |
| --- | --- | --- |
| P29a | 1-dars yo'qlamasi (U37–U39): maktab sozlamasi `GET/PUT /settings/attendance` (`absenceMode` AUTO / SHADOW / ROLLCALL, oyna 15–30, jurnalda); `GET /attendance/roll-calls/current` va `POST /attendance/roll-calls` — oluvchi 1-darsning o'qituvchisi (P16), aniqlanmasa sinf rahbari; ro'yxat eshik ma'lumotidan oldindan to'ldiriladi, faqat istisnolar; U39 jadvali (ROLLCALL: kirmagan — kelmadi darhol, «Darsda» — PRESENT kartasiz, «Kechikdi» — LATE, kirgan + «Darsda yo'q» — `NOT_IN_CLASS` ziddiyati sinf rahbariga NOW; SHADOW: faqat qayd); «Sababli» va mavjud yozuvlar ustidan yozilmaydi (yagona istisno — cron yozgan «kelmadi»: «Darsda» / «Kechikdi» uni tuzatadi, tarixda); 10 soniyalik qaytarish — ilovada. U40: ROLLCALL'da «kelmadi» cron'i tasdiqlanmagan sinfni oyna yopilguncha kutadi — max(oyna oxiri, cron vaqti); SHADOW — AUTO kabi | #95, birlashtirildi (2026-12-09) |
| P29b | SHADOW o'lchovi hisoboti (G4: 1 000 o'quvchi-kunga ≤ 1 soxta «kelmadi»), panelda «Davomat» sozlamasi kartasi (rejim, oyna) va o'lchov natijasi | keyingi |
| P29c | U37 pushlari: har daqiqalik cron, SHADOW / ROLLCALL'da oluvchiga 1-dars boshida `ROLLCALL` (NOW), olinmasa +10 da eslatma; takror tick yangi push bermaydi, tasdiqlansa / oyna yopilsa / oluvchi almashsa / AUTO ga qaytsa — kutayotgani navbatdan olinadi. O'rinbosarlar: `SchoolSubstitution` (sinf, sana, dars, xodim), panelda `GET/POST/DELETE /timetable/substitutions` (`timetable.manage`, bugundan +60 kun, o'quv kuni va jadvaldagi dars, faol o'qituvchi / rahbar / navbatchi, o'tgani o'chirilmaydi, jurnalda), «Dars jadvali»da «O'rinbosarlar»; oluvchi: o'rinbosar → dars o'qituvchisi → sinf rahbari. Q03: ochiq «darsda yo'q» 15 daqiqada hal bo'lmasa — ota-onaga bir marta, kirish vaqti bilan (`parentNotifiedAt`). U39: «Darsda yo'q» navbatchi / sinf rahbari / rahbariyat lentasida (`STUDENT_NOT_IN_CLASS`, ochiq ekan) | tekshiruvda |
| P30 | «Sababli» (U35): `SchoolAbsenceNotice` — ota-ona yuboradi (kasallik / oilaviy / boshqa; o'quv kunlari 3 orqaga … 7 oldinga; izoh ≤ 300 — xodimlardan faqat sinf rahbariga; rasm yo'q), `GET/POST /api/parent/school/absence-notices` (holat tarixi); xodim — `GET /attendance/absence-notices`, `POST …/:id/decision` (tasdiq 1 bosishda, rad etish sabab bilan), `POST …/:id/certificate` («ma'lumotnoma ko'rildi»): `attendance.correct` (sinf rahbari, admin), telefonda ham (AT-S4); faol ariza «kelmadi» ni to'xtatadi (cron nomzodlari filtri va yetkazilmaganni qayta yuborish), tasdiq — qamralgan o'quv kunlari `EXCUSED` (bugungacha darhol, keyingilari o'sha kuni cron bilan; `ABSENT` — tuzatish tarixi bilan); push: sinf rahbariga `ABSENCE_NOTICE` (NOW), ota-onaga qaror; `covering()` — P29 uchun; AT-U35 e2e | #93, birlashtirildi, ishlab turibdi (2026-12-09) |
| Q13 | Vebda direktor / admin uchun majburiy 2FA (server + panel) — farzandim-app-72 | navbatda |

### 5-bosqich — «Rahbar» va reliz

- Server: direktor/admin uchun mobil yo'llar (U52–U62) — majburiy 2FA, bitta telefon, sezgir amallarda biometrik tasdiq.
  Egasi qarori (2026-12-07): server qismi dizayn tasdig'ini kutmasdan boshlanadi (3-bosqichdagidek), ekranlar keyin.
- Ekranlar: R00, D01–D19 (Maktab / Davomat / Xabarlar / Boshqaruv).
- Reliz: do'kon listinglari va tekshiruvchi hisoblari, P28 operatsion ishlar, arzon qurilmada ishlash auditi, xavfsizlik auditi, iOS yig'ish
  (P39).

Qabul: Google Play va App Store'da tasdiqlangan; crash-free ≥ 99,5%.

Server rejasi (har biri alohida PR; R1 — poydevor, qolganlari undan keyin parallel):

| PR | Ish | Holat |
| --- | --- | --- |
| R1 | U52 poydevori — rahbar sessiyasi: direktor / admin roli + 2FA bilan ochilgan MOBILE sessiya (`mfaAt`; demo tekshiruvchi — ozod), vakolatsiz ham ulanadi; telefondagi rahbar ruxsatlari to'plami (`leader.ts`: direktor — xodim qo'shish va to'lov tasdig'i bilan, admin — davomat belgilash bilan) va shu ruxsatlar bo'yicha butun maktab; `@MobileAllowed('leader')` + manifestda `leader` (boshqa telefonga `403 MOBILE_LEADER_ONLY`), rahbar matritsasi e2e; QR ulanishda rahbarga TOTP (kod faqat 2FA yoqilgan rahbarga); 2FA siz sessiya rahbar qilinsa — refreshda yopiladi; `/me` da `shells` (TEACHER / LEADER); birinchi rahbar yo'li — School Mode holati (U57) | #84, birlashtirildi (2026-12-07) |
| R2 | U62 sezgir amallarda qayta tasdiq: `X-Step-Up` — qurilma kaliti bilan imzolangan (sessiya, metod + yo'l, vaqt, bir martalik nonce), `@StepUp()` + manifestda `stepUp`, idempotentlikdan keyin (javobi yo'qolgan so'rov o'sha kalit bilan qayta tasdiqsiz); U57 favqulodda rejim: yoqish — tasdiqsiz, o'chirish — qayta tasdiq bilan (ota-onaga xabar — R4 e'loni); U59 rahbar uchun o'quvchi kartasi (`GET /leader/students/:id`: kartalar, vasiylar) va karta bloki (qayta tasdiq bilan; telefonga chip UID chiqmaydi — mobil javob himoyasida ham); to'lov javobi / yopish ham qayta tasdiq bilan | #87, birlashtirildi (2026-12-08) |
| R3 | U53 «Maktab» bosh sahifasi — `GET /leader/home`: bugungi davomat yig'masi va «Diqqat» (eng muhim 3 ta: favqulodda rejim → javobsiz erta ketish → ochiq ziddiyat → kechikkan yo'qlama; `kind` / `count` / `ids` ≤ 20, matnsiz; bo'sh — «Hammasi joyida»; `generatedAt`) + U54 davomat — `GET /leader/attendance` (kechikkan yo'qlama tepada, keyin eng past foiz; yo'qlama kechikdi = 1-dars tugagan, bugun hech kim belgilanmagan) va `GET /leader/attendance/classes/:id` (kim yo'q, oxirgi tuzatish sababi, vasiy telefoni); direktor belgilamaydi + rahbar lentasi: butun maktab, saqlanganlardan faqat allowlist (chiqib ketdi / qaytdi, xodim o'chirish so'rovi — direktor), psixologik / g'amxo'rlik / xavfsizlik signali hech qachon | #85, birlashtirildi (2026-12-07) |
| R4a | U15, U16, U55 xabarlar: ota-ona suhbatlari telefonga ochildi (`self` — faqat o'z suhbatlari; ilgari manifestda yo'q edi); «Rahbariyatga bildirish» — adresat bitta suhbatni direktor bilan ulashadi (`escalated_at`, audit, direktorga `THREAD_ESCALATED` push tanaffusda); direktor: `/leader/escalations` (ro'yxat, ko'rish, javob — ota-onaga va ustozga `byName` bilan, ✓); admin ko'rmaydi. Panelda bildirilgan suhbatlar ekrani — keyin (server yo'llari tayyor) | #91, birlashtirildi (2026-12-08) |
| R4b | U56 e'lonlar: `POST/GET /leader/announcements` — butun maktab / sinflar (vasiylarga, mavjud yuborish va dispetcher; sukut bo'yicha tanaffusda — auditoriya sinflaridan birortasi ham darsda bo'lmagan birinchi daqiqa) yoki xodimlarga (push navbati `ANNOUNCEMENT`, dars paytida kutadi; lentada `STAFF_ANNOUNCEMENT` — telefon va panelda, faqat oluvchiga); «Shoshilinch» — faqat direktor (`URGENT_DIRECTOR_ONLY`), darhol va jurnalda belgilanadi; qayta tasdiq (U62); panel qo'ng'iroqchasida yangi tur | #89, birlashtirildi (2026-12-08) |
| R5 | U58 xodimlar — `GET /leader/staff` (ilovada / ulanmagan, sinflar; telefon / e-pochta / login / rasmsiz), `GET /leader/staff/:id` (vakolatlar: rahbarlik sinflari, dars yuklamasi fan bilan; to'xtatish sababi), `POST /leader/staff` (faqat direktor; telefondan faqat TEACHER / HOMEROOM — boshqasi `400 role: LEADER_ROLE_PANEL_ONLY`; sinf + fan → QR ulanish kodi, 72 soat), `POST /leader/staff/:id/suspend` (sabab majburiy, auditda; telefon tozalanadi) va `/resume` (faqat direktor), mavjud `POST /staff/:id/mobile-revoke` va `/app-code` rahbarga ochildi (admin direktorga tegmaydi); migratsiya 20261209600000 (`suspended_reason`, `suspended_at`). **Egasi qarori (2026-12-07): «Ustoz kafolati» saqlanadi — haftalik faollik yo'q** (bitta o'qituvchining faollik sonlari hech qayerda chiqmaydi). Qayta tasdiq (`@StepUp()`, U62) — R2 birlashgach chiqarish, to'xtatish va yangi xodimga qo'shiladi | tekshiruvda |
| R6 | U60 to'lovlar (oy holati, oilalar, ota-ona cheklari — rasm Bearer bilan proksi orqali, javob / tasdiq — faqat direktor; summa yo'q — TZ 4.5) + U61 hisobotlar (hafta / oy / o'quv choragi — panel oylik hisobotining o'sha hisob-kitobi, e'tibor talab sinflar, kayfiyat faqat umumiy va < 10 javobda yo'q; Excel — ilova ekrandagi ma'lumotdan o'zi yasaydi) va audit (kanal filtri, oldin/keyinsiz). `/leader/payments*`, `/leader/reports`, `/leader/audit`; javob / yopish — qayta tasdiq bilan (R2) | #86, birlashtirildi (2026-12-07) |
| SA | Xavfsizlik auditi (mobil API, do'kon relizidan oldin) — `docs/USTOZ-SECURITY-AUDIT.md`: CRITICAL yo'q; HIGH (5) va MEDIUM'larning bir qismi tuzatildi (qayta tasdiq: `app-code`, erta ketish qarori, hisobni o'chirish; rahbar audit'i va `/leader/attendance` — «Ustoz kafolati»; davomat sababi fan o'qituvchisiga yo'q) | tekshiruvda |

## Ish tartibi

- Har bosqich alohida worktree va `feat/ustoz-pN-*` shoxchalarida; har PR o'z testlari bilan.
- Har bosqich boshida shu hujjatdagi ro'yxat aniqlashtiriladi, oxirida natija va qolgan ishlar yoziladi.
- Server PR'lari birlashtirilgach avtomatik deploy bo'ladi; ilova relizlari (Play/App Store) faqat egasi bilan kelishib.
