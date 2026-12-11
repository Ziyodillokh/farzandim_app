# «Parvoz Ustoz» — kirish va sessiya API

TZ: U01, U02, U03, U05, U06, U07, U08, U09 (P11, P12, P17, P22). Prefiks — `/api/school`. Ilova tokenlarni **so'rov va javob
tanasida** oladi va yuboradi (cookie yo'q). Ikkala token ham `flutter_secure_storage`da saqlanadi.

Ulanishning asosiy yo'li — panel bergan bir martalik kod (`POST /auth/mobile/activate`). Zaxira yo'l — login va parol
(`POST /auth/mobile/login`), faqat o'qituvchilar uchun.

**Ilovada 2FA (autentifikator) yo'q** — egasi qarori (2026-12-11): ko'p o'qituvchi uni tushunmadi. Telefon hech qachon 6 xonali
kod so'ramaydi va `TOTP_*` xato kodlarini olmaydi; so'rovdagi eski `totp` maydoni e'tiborsiz qoldiriladi. Rahbar (direktor,
admin) telefonga faqat panel bergan kod bilan ulanadi — kodni chiqargan panel sessiyasi 2FA bilan ochilgan (Q13), ishonch
zanjiri shu yerdan o'tadi. Direktor kodini faqat direktorning o'zi oladi (`403 DIRECTOR_CODE_SELF_ONLY`).

## Panelda 2FA majburiy (Q13)

Egasi qarori (2026-12-09): direktor va admin uchun panelda (WEB) ikki bosqichli himoya majburiy. Faqat panelga taalluqli —
ilovada 2FA yo'q (yuqorida); rahbar telefoni shu paneldan olingan kod bilan ulanadi.

- 2FA yoqmagan direktor / admin panelga kiradi, lekin 2FA yoqilmaguncha faqat `GET /auth/me`, `POST /auth/password`,
  `POST /auth/2fa/setup`, `POST /auth/2fa/enable` va chiqish ishlaydi; qolgan barcha so'rovlar — `403 TOTP_SETUP_REQUIRED`.
  Vaqtinchalik parolda avval parol almashtiriladi (`PASSWORD_CHANGE_REQUIRED`), keyin 2FA.
- `/me` da `totpSetupRequired: true` — panel majburiy «2FA ni yoqing» ekranini ko'rsatadi. Yoqilgach to'siq darhol yo'qoladi.
- Majburiy rolda 2FA ni o'zi o'chirib bo'lmaydi: `POST /auth/2fa/disable` — `403 TOTP_REQUIRED`. Yo'qotilgan telefon:
  direktor — operator admin-web'da «parolni tiklash» + «2FA ni tozalash» (`resetTotp`); admin — direktor panel hisobini
  olib (`DELETE /school/staff/:id/account`, 2FA ham tozalanadi) qayta beradi. Oddiy parol tiklash 2FA ni tozalamaydi.
- Demo do'kon tekshiruvchilari — ozod. Muhitda `SCHOOL_WEB_TOTP_REQUIRED=false` — siyosat o'chiriladi (faqat test muhiti).

## Sozlama va versiya (U09)

- **`GET /mobile/config?platform=android|ios&version=1.0.0`** — tokensiz. Ilova uni har ishga tushishda chaqiradi.
  - Javob: `{ platform, latest, minSupported, updateRequired, updateAvailable, isForceUpdate, releaseNotes, storeUrl,
    serverTime }`.
  - `updateRequired: true` bo'lsa, «Yangilang» ekrani ochiladi (`storeUrl` bilan).
  - `serverTime` (ms) refresh imzosi uchun soat farqini hisoblashga kerak.
- **Versiya manbasi** — `backend/config/app-versions.json` → `teacher`. Ota-ona va bola ilovalari ham shu fayldan o'qiydi.
- **`X-App-Version`** sarlavhasi (masalan `1.0.3+27`) har so'rovda, jumladan refresh'da yuboriladi.
  - Versiya `minSupported` dan eski bo'lsa — `426 UPDATE_REQUIRED`, `{ minVersion, storeUrl }` bilan.
  - Ulanish (`activate`) va zaxira kirish `device.appVersion` ni tekshiradi. Eski ilova kodni sarflamaydi.
- **Maktab bo'yicha o'chirish kaliti** — Parvoz operatori boshqaradi (admin panel, `PATCH /api/admin/schools/:id/ustoz`).
  - O'chirilsa, shu maktab telefonlari `403 APP_DISABLED` oladi: so'rov, refresh, ulanish va kirish.
  - Ilova «Ilova vaqtincha o'chirilgan» ekranini ko'rsatadi. Sessiya saqlanadi, kalit yoqilgach ilova davom etadi.
  - Maktab paneli ishlayveradi.

## Qurilma kaliti

- Ilova birinchi ulanishdan oldin **P-256** kalit juftini yaratadi. Android'da bu Keystore (bor bo'lsa StrongBox), iOS'da
  Secure Enclave. Yopiq kalit eksport qilinmaydi.
- Ochiq kalit serverga base64 (yoki base64url) ko'rinishida ketadi. Server ikki shaklni qabul qiladi:
  - SPKI DER — Android'dagi `PublicKey.getEncoded()`;
  - 65 baytli `04‖X‖Y` — iOS'dagi `SecKeyCopyExternalRepresentation`.
- Kalit yo'qolsa (ilova o'chirib qayta o'rnatilsa), sessiya ham yo'qoladi: xodim qayta ulanadi.
  - Android'da ilova o'chirilganda Keystore kaliti va ombor ham o'chadi.
  - iOS'da Keychain (kalit ham, refresh token ham) ilova o'chirilgandan keyin saqlanib qoladi. Shuning uchun ilova
    o'rnatilgandan keyingi birinchi ishga tushishda sessiya va kalitni o'zi tozalaydi.
- Mijoz amalga oshirilishi — `packages/parvoz_core` (`SessionManager`, `ApiClient`, `PlatformDeviceKey`).

## `POST /auth/mobile/activate` — kod bilan ulanish (asosiy yo'l)

Direktor yoki admin panelda «Ilovaga ulash» ni bosadi va bir martalik kod oladi. Kod QR va qog'ozdagi 10 belgi ko'rinishida
bo'ladi.

- QR mazmuni — `parvozustoz://activate?code=ABCDEFGHJK` havolasi. Telefon kamerasi bilan skanerlansa, ilova ochiladi.
- Qog'ozda kod `ABCD-EFG-HJK` ko'rinishida yoziladi.
- Server kodni moslashuvchan qabul qiladi: kichik harf, bo'sh joy, chiziqcha, `O`→`0`, `I`/`L`→`1`. QR havolasining o'zini
  ham qabul qiladi.

```json
{ "code": "ABCD-EFG-HJK", "device": { "publicKey": "MFkwEwYH…", "platform": "ANDROID", "name": "Redmi Note 12", "appVersion": "1.0.0" } }
```

`200` — `mobile/login` bilan bir xil shakl (`accessToken`, `refreshToken`, `sessionId`, `me`).

- Hech kimga parol va 2FA kerak emas: kodning o'zi bir martalik omil, qurilma kaliti esa ikkinchi omil. Eski ilova
  yuboradigan `totp` e'tiborsiz qoldiriladi (to'g'ri yoki noto'g'ri — farqi yo'q, urinish ham, blok ham yo'q).
- Rahbar (direktor / admin, U52) ham shu yo'l bilan ulanadi va darhol rahbar sessiyasini oladi (`me.shells` da `LEADER`).
  Rahbar uchun bu yagona yo'l: zaxira kirish unga yopiq (`403 LEADER_CODE_ONLY`, quyida).
- Panel hisobi (login) yo'q xodim ham shu yo'l bilan ulanadi.
- Xodimning boshqa telefondagi sessiyasi yopiladi.

Kod qoidalari:
- Birinchi ulanish kodi 72 soat, yangi telefon yoki tiklash kodi 24 soat amal qiladi.
- Tiklash kodi berilishi bilan eski telefon chiqariladi.
- Yangi kod oldingi ishlatilmagan kodni bekor qiladi.

Xatolar:

| HTTP | code | Ilova nima qiladi |
| --- | --- | --- |
| 400 | `VALIDATION` | `device.publicKey: errors.mobile.deviceKey` — kalit yaroqsiz |
| 401 | `ACTIVATION_INVALID` | «Kod noto'g'ri» — qayta kiritish |
| 401 | `ACTIVATION_USED` | «Kod ishlatilgan yoki bekor qilingan — rahbardan yangisini so'rang» |
| 401 | `ACTIVATION_EXPIRED` | «Kod muddati o'tgan — rahbardan yangisini so'rang» |
| 401 | `ACTIVATION_LOCKED` | 5 ta xato urinish — «Kod yopildi, rahbardan yangisini so'rang» |
| 403 | `MOBILE_PANEL_ONLY` / `MOBILE_NO_ASSIGNMENT` / `SCHOOL_SUSPENDED` / `STAFF_INACTIVE` | to'siq ekrani (E31) |
| 429 | `RATE_LIMITED` / `LOCKED` | `retryAfterSeconds` dan keyin |

## `POST /auth/mobile/login` — zaxira kirish

```json
{
  "school": "24-maktab",
  "username": "n.rahimova",
  "password": "••••••••••",
  "device": { "publicKey": "MFkwEwYH…", "platform": "ANDROID", "name": "Samsung Galaxy A14", "appVersion": "1.0.0" }
}
```

`200`:

```json
{ "accessToken": "eyJ…", "expiresIn": 900, "refreshToken": "<sessionId>.<sir>", "sessionId": "<uuid>", "me": { … } }
```

- `me` — `/auth/me` bilan bir xil shakl. Telefonda `scope` doim `OWN_CLASS`. `permissions` va `classes` faqat xodimning
  vakolatidan, rahbarda — yana rahbar to'plamidan olinadi (quyida «Telefonda huquq» va «Rahbar rejimi»).
- 2FA so'ralmaydi — xodim vebda 2FA yoqqan bo'lsa ham (`totp` yuborilsa, e'tiborsiz qoldiriladi).
- Rahbar (direktor / admin) bu yo'l bilan kirmaydi: parol to'g'ri bo'lsa `403 LEADER_CODE_ONLY` («Leaders connect the app
  with a one-time code from the school panel») — ilova «Rahbar ilovaga Maktab paneli bergan kod bilan ulanadi» ekranini
  ko'rsatadi. Parol noto'g'ri bo'lsa — oddiy `401 INVALID_CREDENTIALS` (rol oshkor qilinmaydi). Sessiya ochilmaydi.
- Xodimning boshqa telefondagi sessiyasi yopiladi: bitta xodimga bitta telefon.
- Istisno — do'kon tekshiruvchilari (P23): «Namuna maktabi» (`school: "namuna"`) dagi `app-review` va `play-review`.
  Ular bir necha telefonda bir vaqtda ishlaydi; rahbar roli berilsa ham parol bilan kiradi (`LEADER_CODE_ONLY` ularga
  tegmaydi — do'kon ko'rigi kodsiz o'tadi). Parol, kirish limitlari, qurilma kaliti va imzolangan refresh — oddiy qoida
  bo'yicha. Istisno faqat demo maktabda amal qiladi; parol serverdagi `DEMO_REVIEWER_PASSWORD` dan.

Xatolar (`code`):

| HTTP | code | Ilova nima qiladi |
| --- | --- | --- |
| 400 | `VALIDATION` | Forma xatosi. `device.publicKey: errors.mobile.deviceKey` — kalit yaroqsiz |
| 401 | `INVALID_CREDENTIALS` | «Login yoki parol noto'g'ri» |
| 403 | `LEADER_CODE_ONLY` | Rahbar: «Ilovaga Maktab paneli bergan bir martalik kod bilan ulaning» (QR ekraniga) |
| 403 | `PASSWORD_CHANGE_REQUIRED` | «Vaqtinchalik parolni Maktab panelida almashtiring» |
| 403 | `MOBILE_PANEL_ONLY` | «Ish joyingiz — Maktab paneli» (psixolog) |
| 403 | `MOBILE_NO_ASSIGNMENT` | «Sizga hali sinf biriktirilmagan» |
| 429 | `LOCKED` / `RATE_LIMITED` | `retryAfterSeconds` dan keyin |

## `POST /auth/mobile/refresh` — imzolangan yangilash

```json
{ "refreshToken": "<sessionId>.<sir>", "timestamp": 1797000000000, "nonce": "q3Jf9x0bVYc2Lw8sT1aZ", "signature": "MEUCIQ…" }
```

- `timestamp` — ms (Unix epoch), qurilma soati bo'yicha. Server vaqtidan ±5 daqiqa ichida bo'lishi kerak.
- `nonce` — har urinish uchun yangi. Uzunligi 16–64 belgi, `[A-Za-z0-9_-]`.
- `signature` — quyidagi matnning ECDSA P-256 / SHA-256 imzosi, base64. DER (Android) ham, 64 baytli `r‖s` (iOS
  `rawRepresentation`) ham qabul qilinadi. Imzolanadigan matn UTF-8 da, qatorlar orasida `\n`:

```text
parvoz-ustoz-refresh/v1
<sessionId>
<timestamp>
<nonce>
```

`200` — login bilan bir xil shakl. **`refreshToken` bo'lmasligi mumkin:** bu parallel so'rov yutqazganini bildiradi. Unda
saqlangan refresh token o'zgarmaydi, faqat `accessToken` yangilanadi.

Mijoz qoidalari:

1. **Bir vaqtda bitta refresh** (single-flight). Barcha 401 lar bitta refresh'ni kutadi.
2. Yangi `refreshToken` avval xavfsiz omborga yoziladi, keyin `accessToken` ishlatiladi.
3. Tarmoq uzilsa yoki javob kelmasa, saqlangan refresh token bilan qayta uriniladi. Har urinishda **yangi nonce va yangi
   imzo** bo'ladi: ishlatilgan nonce har doim `REPLAY` oladi, hatto oldingi urinish 403 yoki 5xx bilan tugagan bo'lsa ham.
   Server oldingi sirni qabul qiladi, shuning uchun xodim tizimdan chiqmaydi.
4. Kutish muddati o'tgan so'rov **bekor qilinadi** (dio `CancelToken`). Uning kech kelgan javobi hech qachon saqlanmaydi.
   Saqlansa, eskirgan sir keyingi refresh'da sessiyani yopadi.
5. 2FA vebda o'chirilsa (xavfsizlik sozlamasi o'zgardi — ilovada 2FA bo'lmasa ham), parol almashtirilsa yoki admin parolni
   tiklasa, telefon sessiyasi yopiladi (`SESSION_REVOKED`).

Xatolar:

| HTTP | code | Ilova nima qiladi |
| --- | --- | --- |
| 401 | `SESSION_REVOKED` | **Tozalash:** tokenlar, kesh va rasmlar o'chiriladi → ulanish ekrani |
| 401 | `SESSION_EXPIRED` | Muddat tugadi (30 kun ishlatilmadi yoki 31-avgust) → tozalash, qayta ulanish |
| 401 | `DEVICE_SIGNATURE_INVALID` | Kalit mos emas (token boshqa qurilmaga ko'chirilgan) → tozalash |
| 401 | `REPLAY` | Shu nonce ishlatilgan → yangi nonce bilan qayta urinish |
| 401 | `CLOCK_SKEW` | `serverTime` (ms) dan soat farqini hisoblab, qayta imzolash |
| 403 | `MOBILE_NO_ASSIGNMENT` | «Vakolat yo'q» ekrani. Sessiya **saqlanadi** — keyinroq qayta urinish |
| 403 | `MOBILE_PANEL_ONLY` | «Ish joyingiz — Maktab paneli» |
| 403 | `SCHOOL_SUSPENDED` | «Maktab to'xtatilgan». Sessiya saqlanadi |
| 429 | `RATE_LIMITED` | `retryAfterSeconds` dan keyin |

Muddat: har refresh sessiyani 30 kunga uzaytiradi, lekin o'quv yili oxiri — **31-avgust 23:59 (Toshkent)** — dan oshirmaydi.

## Access token

`Authorization: Bearer <accessToken>`, 15 daqiqa. MOBILE sessiya faqat `@MobileAllowed()` yo'llarga kiradi. Qolgan
yo'llarga `403 MOBILE_NOT_ALLOWED` qaytadi. Ro'yxat — `backend/src/school/auth/mobile-routes.ts`. Bekor qilingan sessiya
darhol `401` oladi. Shunda ilova refresh qiladi va `SESSION_REVOKED` ni oladi.

Har so'rovda kelishi mumkin bo'lgan to'siqlar:
- `426 UPDATE_REQUIRED` — ilova eski;
- `403 APP_DISABLED` — maktabda ilova o'chirilgan;
- `403 MOBILE_PANEL_ONLY` — rol psixologga o'zgargan.

Ilovadagi har bir yozish amali maktab audit jurnalida **ilova kanali** (`MOBILE`) va sessiya identifikatori bilan qayd
etiladi. Panelda u «Ilova» belgisi bilan ko'rinadi.

## «Qurilmalarim» (E28)

- `GET /auth/sessions` → `{ items: [{ id, channel, deviceName, devicePlatform, appVersion, userAgent, createdAt, lastUsedAt, current }] }`
  — o'z faol sessiyalari (panel va ilova). Sir, kalit va IP qaytmaydi.
- `DELETE /auth/sessions/:id` → `204` — o'z sessiyasini yopadi. Joriy sessiyani yopish — ilovadan chiqish.
  Boshqa xodimning sessiyasi uchun `404` qaytadi.

## Panel: «Ilovaga ulash» va «Ilovadan chiqarish»

Ikkala yo'lning ruxsati — `staff.appAccess` (direktor, admin). Direktor ilova kodini **faqat o'zi** oladi (egasi qarori,
2026-12-11: ilovada 2FA yo'q, rahbar telefoni shu kod bilan ulanadi): boshqa xodim — admin ham, boshqa direktor ham —
`403 DIRECTOR_CODE_SELF_ONLY` («Only the director can issue their own app code») oladi, kod yaratilmaydi. Panel direktor
qatorida «Ilovaga ulash» ni boshqalarga nofaol qiladi (izoh bilan). Direktorni ilovadan faqat direktor chiqaradi.
Parvoz operatori (admin-web) xodim kodini bermaydi.

- `POST /staff/:id/app-code` → `201`, `{ code, qrPayload, kind: FIRST | RESET, expiresAt, staff, school }`. Rahbar uchun
  2FA sharti yo'q (avvalgi `409 TOTP_SETUP_REQUIRED` olib tashlandi).
  - Kodning o'zi faqat shu javobda keladi; bazada faqat HMAC xeshi saqlanadi.
  - Psixolog, vakolati yo'q yoki nofaol xodim uchun `409`, `code` maydonida sabab bilan (`MOBILE_PANEL_ONLY`,
    `MOBILE_NO_ASSIGNMENT`, `STAFF_INACTIVE`).
- `POST /staff/:id/mobile-revoke` → `{ revoked: n }`. Telefon darhol tozalash pushini oladi (quyida). Push yetmasa, keyingi
  aloqada `SESSION_REVOKED` oladi.
- Xodimlar ro'yxatida faqat `appConnected` (bor yoki yo'q) chiqadi. Oxirgi faollik vaqti ataylab qaytmaydi: «Ustoz
  kafolati» bo'yicha rahbar ilovadagi faollikni ko'rmaydi.
- Panel hisobini yaratish yoki o'chirish telefonga tegmaydi, chunki ilova ulanishi parolga bog'liq emas.
- Telefonni chiqaradigan amallar: parolni tiklash, faolsizlantirish, «Ilovadan chiqarish», tiklash kodi, 2FA ni o'chirish va
  hisobni o'chirish so'rovi.

## Push (P17)

- `PUT /auth/mobile/push-token` → `204`. Tana: `{ token, language? }`, `language` — `uz`, `ru` yoki `en`.
  - FCM tokeni joriy telefon sessiyasiga yoziladi.
  - Shu token boshqa sessiyada bo'lsa, u yerdan olinadi.
  - Panel (WEB) sessiyasi chaqirsa — `403 MOBILE_ONLY`.
  - Ilova uni har ishga tushishda va `onTokenRefresh` da chaqiradi.
- Push matnlari xodim tilida keladi. Yopilgan sessiyaga oddiy push hech qachon ketmaydi.
- **`STAFF_SESSION_WIPE`** — faqat ma'lumotli push, ekranda ko'rinmaydi: `data = { type: 'STAFF_SESSION_WIPE', sessionId }`.
  - Ilova uni faqat `sessionId` uning **joriy** sessiyasiga teng bo'lsa bajaradi: tokenlar, kesh va rasmlar o'chiriladi va
    ulanish ekrani ochiladi.
  - Boshqa `sessionId` li xabar e'tiborsiz qoldiriladi. Masalan, o'sha telefonda qayta ulanganda eski sessiyaning xabari
    keladi.
  - Xabar bir marta yuboriladi, so'ng token o'chiriladi. Telefon onlayn bo'lmasa, tozalash keyingi aloqadagi
    `SESSION_REVOKED` bilan bo'ladi.

## Hisobni o'chirish (U08)

Do'kon talabi: hisobni ilova ichidan o'chirish mumkin bo'lishi kerak. Panel profilida ham shu tugma bor.

- `POST /auth/deletion-request` → `200 { requestedAt, anonymizeAfter }`. Telefon (MOBILE) va panel sessiyasi chaqira oladi.
  - Ilova: tana `{ "confirm": true }` va qayta tasdiq imzosi (`X-Step-Up`, «Qayta tasdiq (U62)»; imzosiz — `403
    STEP_UP_REQUIRED`). Paroli bo'lmagan o'qituvchi ham so'ray olishi uchun parol so'ralmaydi — PIN yoki biometriya
    qurilma kaliti imzosi bilan serverda tekshiriladi (xavfsizlik auditi, 2026-12-08).
  - Panel: tana `{ "confirm": true, "password": "…" }` — joriy parol bilan, chunki tab ochiq qolgan bo'lishi mumkin.
    Parol noto'g'ri bo'lsa — `400`, `message: "password: errors.auth.wrongPassword"`.
  - `confirm` yo'q bo'lsa — `400`.
- So'rovdan keyin darhol:
  - hisob faolsiz bo'ladi, barcha sessiyalar (panel va telefon) yopiladi, telefonga `STAFF_SESSION_WIPE` ketadi;
  - shu javobdagi access token keyingi so'rovda `401` oladi, ilova ulanish ekraniga qaytadi;
  - direktorga bildirishnoma (`STAFF_DELETION_REQUEST`) boradi. Unda faqat xodim ismi bor;
  - xodimlar ro'yxatida «O'chirish so'ralgan» belgisi va o'chirish sanasi chiqadi.
- Takroriy so'rov — o'sha sana bilan qaytadi.
- Direktor va psixolog hisoblari — `409`: ularni Parvoz operatori o'chiradi. Ilova bu holda operatorga murojaat qilishni
  so'raydi.
- 30 kun ichida direktor xodimni qayta faollashtirsa, so'rov bekor bo'ladi va bildirishnoma lentadan olinadi.
- `anonymizeAfter` dan keyingi tungi ishda (03:55, Toshkent) ma'lumotlar o'chiriladi:
  - ism «Sobiq xodim» bo'ladi; lavozim, telefon, email, rasm, login, parol va 2FA o'chiriladi;
  - sessiyalar (qurilma nomi, IP), ulanish kodlari, idempotentlik keshi va tabel izohlari o'chiriladi, faol karta bloklanadi;
  - ism nusxa sifatida yozilgan joylar — dars jadvalidagi o'qituvchi ismi va xodim modulidagi jurnal yozuvlari (masalan, karta
    biriktirish) — «Sobiq xodim» bo'ladi. Ism aniq mos kelganda almashtiriladi; maktabda shu ismli boshqa xodim bo'lsa,
    uning yozuvlarini buzmaslik uchun tegilmaydi;
  - jurnalda xodim yozgan amallar «Sobiq xodim» nomi bilan, IP siz qoladi. Xodim haqidagi yozuvlardan tafsilot olib
    tashlanadi;
  - maktab yozuvlari (davomat, tabel, dars yuklamasi, yozishmalar) joyida qoladi;
  - bunday xodimni tahrirlab, faollashtirib yoki unga login berib bo'lmaydi (`409`). Kerak bo'lsa, yangi xodim sifatida
    qo'shiladi.

## Telefonda huquq (U07)

- Telefondagi huquq — **rol ruxsati VA vakolat** kesishmasi:
  - dars yuklamasi yoki rahbarlik fan o'qituvchisi ruxsatlarini beradi;
  - rahbarlik sinf rahbari ruxsatlarini beradi, faqat o'sha sinfda.
- O'qituvchi rejimida hech kim butun maktab doirasida emas. Masalan, 8-B da dars beradigan direktor o'qituvchi qobig'ida
  faqat 8-B ni ko'radi. Istisno — rahbar sessiyasi (quyida).
- Veb paneldagidan ko'p huquq telefonda hech qachon bo'lmaydi.
- Psixologga va hech qanday vakolati yo'q xodimga (rahbardan tashqari) MOBILE sessiya berilmaydi.

## Rahbar rejimi (U52)

- Rahbar sessiyasi — direktor yoki admin rolidagi xodimning istalgan MOBILE sessiyasi (2FA shart emas; rahbar telefonga
  faqat panel kodi bilan ulanadi). Rahbarga dars yuklamasi shart emas.
- `me.shells` — ilova ochadigan qobiqlar: `TEACHER` (dars yuklamasi yoki rahbarlik bor), `LEADER` (rahbar sessiyasi).
  Ikkalasi bo'lsa — rejim almashtirgich. Faqat telefonda keladi; har `/me` va refreshda yangilanadi (vakolat o'zgarsa
  keyingi ochilishda qobiq yangilanadi).
- Rahbar sessiyasida `permissions` ga telefondagi rahbar to'plami qo'shiladi va shu ruxsatlar bo'yicha butun maktab
  ko'rinadi. Direktor: xodim qo'shish / to'xtatish va to'lov tasdig'i bilan, davomat belgilamaydi. Admin: davomat belgilash
  bilan, to'lov tasdig'i va xodim qo'shishsiz. Sozlamalar, dars yuklamasi, jadval, psixologik bo'limlar — telefonda hech
  qachon. Uy ishi kabi o'qituvchi ruxsatlari rahbarda ham faqat o'z sinflarida.
- Rahbar yo'llari (boshqa telefon sessiyasiga `403 MOBILE_LEADER_ONLY` — rol ruxsati bo'lsa ham):
  - `GET /school-mode/overview` — School Mode holati (U57);
  - `POST /school-mode/emergency` (`{ scope: 'SCHOOL' | 'CLASS', classIds?, reason }`) — favqulodda rejim (U57), qayta
    tasdiqsiz: tezlik muhim, 3 soniya bosib turish ilovada. Ota-onalarga xabar — yoqilgandan keyin ilova e'lon taklif qiladi
    (R4, U56). `POST /school-mode/emergency/off` («Qaytarish») — **qayta tasdiq bilan**: haqiqiy favqulodda holatni bekor
    qiladi;
  - `GET /leader/students/:id` — o'quvchi kartasi (U59): `{ id, fullName, classId, className, cards: [{ id, number, status,
    blockedAt, blockedReason }], guardians: [{ id, fullName, relation, phone }] }` (kartalar — avval faollari);
  - `POST /cards/:id/block` (`{ reason: 'LOST' | 'BLOCKED', note? }`) — karta bloki, **qayta tasdiq bilan** (U62, quyida).
    Telefonga javobda chip UID yo'q (karta nusxasini yasashga yetadi);
  - keyingi PR'lardagilar (R3–R6).
- Mavjud telefon yo'llari ham rahbar to'plamidagi ruxsat bo'yicha butun maktabda ishlaydi (panel huquqidan oshmaydi):
  `GET /attendance/classes/:id/today` (U54), admin uchun davomat belgilash, tuzatish va erta ketish ro'yxati / qarori.
  Bildirishnomalar lentasi rahbarda — «Rahbar: bosh sahifa va davomat» bo'limiga qarang.
- O'qituvchi rahbar (direktor / admin) qilinsa — telefoni yopilmaydi: rol o'zgarishi `tokenVersion` ni oshiradi, keyingi
  refreshda `me.shells` ga `LEADER` qo'shiladi. Vebda 2FA o'chirilsa — barcha telefon sessiyalari yopiladi (oldingidek).

## Rahbar: bosh sahifa va davomat (U53, U54)

To'rtala yo'l faqat rahbar sessiyasiga (`403 MOBILE_LEADER_ONLY`), butun maktab bo'yicha. Har javobda `generatedAt` — ilova
oxirgi ma'lumotni internetsiz ko'rsatganda uning vaqti.

- `GET /leader/home` (`dashboard.view`) → `{ generatedAt, date, schoolDay, attendance: { counts, rate, arrived, decided,
  trend } | null, attention: [{ kind, count, ids, classIds }] }`.
  - `rate` — `null`, agar bugun hech kim belgilanmagan bo'lsa (0% emas).
  - `trend: { previousDate, delta } | null` (D03 «+1,2%») — bugungi «keldi» foizi (`(PRESENT + LATE + LEFT_EARLY) /
    belgilangan`) minus OLDINGI O'QUV KUNI xuddi shu Toshkent soatidagi foiz, bir kasr xonasigacha (`delta: -3.3`).
    Kechagi holat o'sha soatda qanday bo'lgani ishonchli vaqtlardan tiklanadi: yozuv `createdAt` (server vaqti) va
    har holat o'zgarishidagi tuzatish (`at`, `from`) — keyin tuzatilgan holat o'sha soatga qo'yilmaydi. Oldingi o'quv
    kuni — bugungi sinflar smenasi va bayramlar bo'yicha 7 kungacha orqaga. `null`: bugun yoki o'sha kunning shu soatida
    hech kim belgilanmagan, yoki 7 kun ichida o'quv kuni yo'q. Arxivlangan o'quvchilar hisobga kirmaydi.
  - `attention` — ko'pi bilan 3 ta, ustuvorlik tartibida: `EMERGENCY` (faol favqulodda rejim; `classIds` — sinf rejimida),
    `EARLY_EXIT_PENDING` (bugungi javobsiz erta ketish; `ids` — so'rovlar), `ATTENDANCE_CONFLICT` (bugungi ochiq ziddiyat;
    `ids` — ziddiyatlar), `ROLLCALL_LATE` (1-dars tugagan, smena hali tugamagan, bugun bitta ham yozuvi yo'q sinf; `ids` — sinflar).
  - `ROLLCALL_LATE` — faqat sinf darajasida (egasi qarori, 2026-12-07): unda vaqt va o'qituvchi ismi yo'q, hech qanday
    hisobotga yozilmaydi va o'qituvchi bo'yicha ko'rsatkichga aylanmaydi («Ustoz kafolati»).
  - `ids` / `classIds` — ko'pi bilan 20 ta, `count` — haqiqiy son. Matn yo'q: ilova `kind` ni tarjima qiladi; bo'sh
    ro'yxat — «Hammasi joyida». Tez amallar — `me.permissions` dan.
- `GET /leader/attendance` (`attendance.view`) → `{ generatedAt, date, totals, classes: [{ classId, className, grade,
  letter, shiftName, counts, rate, rollcallLate }] }` — bugungi o'quv kunidagi sinflar: avval `rollcallLate`, keyin eng
  past foiz (`rate: null` — oxirida). Sinf rahbari ismi va yo'qlama vaqti yo'q (xavfsizlik auditi H4, «Ustoz kafolati»).
- `GET /leader/attendance/students?status=LATE|ABSENT&page=&limit=` (`attendance.view` + `students.view`; D04 «Kechikdi ·
  14» / «Kelmadi · 21») → `{ generatedAt, date, status, items: [{ studentId, name, classId, className, status, inAt,
  parentNotifiedAt, parentApp }], pagination }` — bugun shu holatdagi o'quvchilar butun maktab bo'yicha (rahbar ko'radigan
  sinflar, faqat bugun o'quv kuni bo'lgan sinflar, arxivdagilarsiz — `totals` bilan bir xil). Tartib: sinf, keyin ism.
  `limit` 1–50 (standart 30). `status` boshqa qiymat, ortiqcha parametr — `400`. Dam olish kuni — bo'sh ro'yxat.
  - `inAt` — kelgan vaqt (kechikkanda); `parentNotifiedAt` — bugungi yetkazilgan birinchi «kelmadi» bildirishnomasi vaqti
    (yetkazilmagan yoki yo'q — `null`); `parentApp` — kamida bitta vasiysi Parvoz Parents'ga ulangan (`LINKED`).
- `GET /leader/attendance/classes/:id` (`attendance.view` + `students.view`) → `{ generatedAt, classId, className, date,
  schoolDay, counts, missing: [{ studentId, name, status, inAt, outAt, reason, guardians: [{ name, relation, phone }],
  parentNotifiedAt, parentApp }], late: [{ studentId, name, inAt }] }`.
  - `missing` — kelmagan (`ABSENT`), sababli (`EXCUSED`), erta ketgan (`LEFT_EARLY`) va belgilanmagan (`status: null`).
  - `late` (D05 «Kechikdi») — bugun kechikib kelganlar va kelgan vaqti, ism bo'yicha; `missing`ga qo'shilmaydi (u «kim
    yo'q» ro'yxati bo'lib qoladi, eski ilovalar uchun ham).
  - `parentNotifiedAt` / `parentApp` — yuqoridagidek («ota-onaga xabar ketdi · 08:45», «ilovasiz oila»).
  - `reason` — oxirgi tuzatish sababi (bo'lmasa `null`); `phone` — bir bosishda qo'ng'iroq uchun.
  - O'quv kuni bo'lmasa (dam olish, bayram) — `schoolDay: false`, `missing: []`, `late: []`.
  - O'quvchi kartasi — `studentId` bilan (R2). Boshqa maktab sinfi — `404`.
- Belgilash — mavjud `POST /attendance/mark` (+ `expectedStatus`): admin istalgan sinfda, direktor — `403` (rolida yo'q).
- Bildirishnomalar lentasi (`GET /notifications/feed`) rahbar sessiyasida butun maktab bo'yicha, lekin saqlangan
  bildirishnomalardan faqat «chiqib ketdi / qaytdi» va xodim hisobini o'chirish so'rovi (direktor). Hisoblanadiganlar
  (erta ketish, e'lonlar, favqulodda rejim, to'lov tekshiruvi — direktor) ruxsat bo'yicha. Psixologik, g'amxo'rlik,
  xavfsizlik signali va panel ishlari (ulanish so'rovlari, ma'lumot o'chirish, kirishni tiklash, jadval xatosi) telefonga
  hech qachon chiqmaydi. O'qituvchi rejimida lenta o'zgarmagan.

## Rahbar: e'lonlar (U56)

Faqat rahbar sessiyasi (boshqa telefonga `403 MOBILE_LEADER_ONLY`).

- `POST /leader/announcements` `{ target: 'SCHOOL'|'CLASSES'|'STAFF', classIds?, includeStudents?, title, body, urgent? }`
  — qayta tasdiq bilan (`X-Step-Up`, U62). Ruxsat: butun maktab va xodimlar — `messages.sendSchool`, sinflar —
  `messages.sendClass` (ikkala rahbarda bor).
  - Vasiylarga (`SCHOOL`, `CLASSES`; `includeStudents` — o'quvchilarning o'z ilovasida ham): sukut bo'yicha tanaffusda —
    auditoriya sinflaridan birortasi ham darsda bo'lmagan birinchi daqiqaga rejalashtiriladi (`status: SCHEDULED`,
    `scheduledAt`), dars bo'lmasa, tanaffusda yoki dam olish kuni — darhol (`SENT`).
  - Xodimlarga (`STAFF`): maktabning barcha faol xodimlari, yuboruvchidan tashqari. Push — toifa «Maktab e'loni» (matn
    qulf ekranida yo'q), dars paytida kutadi (keyingi tanaffusda); lentada `STAFF_ANNOUNCEMENT` (`params`: `title`, `body`,
    `byName`, `urgent`) — telefonda va panelda, faqat oluvchiga.
  - `urgent: true` — «Shoshilinch»: faqat direktor (admin — `403 URGENT_DIRECTOR_ONLY`); darhol (vasiylarga — muhim
    belgisi bilan, xodimlarga — dars paytida ham), jurnalda «Shoshilinch» va `params.urgent`.
  - Javob `201`: `{ id, target, title, body, urgent, status, scheduledAt, sentAt, audienceNames, includeStudents, stats? |
    recipients? }` — vasiy e'lonida `stats: { recipients, delivered, read }`, xodim e'lonida `recipients`.
- `GET /leader/announcements?page=&limit=` (`messages.view`) → `{ items, pagination }` — so'nggi yuborilgan va
  rejalashtirilgan vasiy e'lonlari hamda xodim e'lonlari (yangisi birinchi, `authorName` bilan); qoralamalar yo'q.

## Rahbar: to'lovlar va hisobotlar (U60, U61)

Faqat rahbar sessiyasi (boshqa telefonga `403 MOBILE_LEADER_ONLY`). Ko'rish — direktor va admin, chekka javob va uni
yopish — faqat direktor (admin — `403`). Summa yo'q: platforma to'lov qabul qilmaydi va qarz hisoblamaydi, faqat
eslatma sanalari (TZ 4.5). Telefonga to'lov tarixi, kim nima qilgani, chek saqlash kaliti va imzoli havola chiqmaydi.

- `GET /leader/payments/summary` → `{ families, dueSoon, overdue, prepaid, paused, nearestDate, dueSoonDays,
  openVerifications }` — oy holati.
- `GET /leader/payments?filter=DUE_SOON|OVERDUE|PREPAID|PAUSED&classId=&search=&page=&limit=` → `{ items: [{ id,
  guardianName, phone, linked, children: [{ name, className }], nextDate, prepaidMonths, paused, dueSoon, overdue,
  openVerifications }], pagination }`.
- `GET /leader/payments/verifications?status=OPEN|ANSWERED|CLOSED&search=&page=&limit=` → `{ items: [{ id, guardianName,
  phone, children, message, createdAt, status, answer, answeredByName, answeredAt, hasReceipt, payment: { nextDate,
  prepaidMonths, paused } }], pagination, counts }` — ochiqlari birinchi.
- `GET /leader/payments/verifications/:id/receipt` — chek rasmi (Bearer bilan, backend orqali oqim; `hasReceipt` bo'lsa).
  Chek yo'q yoki boshqa maktabniki — `404`.
- `POST /leader/payments/verifications/:id/answer` `{ text, newDate? }` — javob ota-onaga push bilan boradi; `newDate`
  — keyingi eslatma sanasi (to'lov tasdig'i). `POST /leader/payments/verifications/:id/close`. Ikkalasi `201` va chek
  ko'rinishini qaytaradi; yopilgan chekka — `409`. Barmoq izi bilan qayta tasdiq — R2 (U62).
- `GET /leader/reports?period=WEEK|MONTH|QUARTER&date=YYYY-MM-DD` (standart — joriy hafta) → `{ period, first, last,
  quarterNo?, until, schoolDays, generatedAt, attendance, parents, schoolMode, messages, learning, care,
  attentionClasses }`. Hafta — dushanba–yakshanba, chorak — maktabning o'quv choragi (bo'lmasa kalendar chorak); bo'limlar
  panel oylik hisobotidagi hisob-kitob, ruxsat bo'lmasa `null`. `care` — faqat umumiy `{ surveys, invited, respondents,
  participation, wellbeing }`, 10 dan kam javobda `wellbeing: null`; kesimlar telefonga chiqmaydi.
  `attentionClasses` — davomati 90% dan past yoki maktab o'rtachasidan ≥ 5 punkt past sinflar (eng pasti birinchi,
  ko'pi bilan 5), `reasons`: `LOW_ATTENDANCE`, `LOW_PARENT_LINK` (ota-ona ulanishi < 50%); davomati hisoblanmagan sinf
  yo'q. Excel fayli serverda yasalmaydi — ilova ekrandagi shu ma'lumotdan o'zi yasaydi.
- `GET /leader/audit?channel=PANEL|MOBILE|SYSTEM&module=&actorId=&from=&to=&search=&page=&limit=` → `{ items: [{ id, at,
  actorName, module, action, summary, params?, channel? }], pagination }` — telefon va paneldagi har amal; oldin / keyin
  nusxalari va sessiya telefonga chiqmaydi.

## Rahbar: xodimlar (U58)

Faqat rahbar sessiyasiga (`403 MOBILE_LEADER_ONLY`). Ro'yxat va varaq — ikkala rahbar (`staff.view`); yangi xodim, to'xtatish
va qayta faollashtirish — faqat direktor (`staff.manage`); chiqarish va ulanish kodi — ikkalasi (`staff.appAccess`), admin
direktorga tegmaydi (`403`; direktor kodi — `403 DIRECTOR_CODE_SELF_ONLY`, uni faqat direktorning o'zi oladi).

- `GET /leader/staff` → `{ items: [{ id, fullName, position, role, active, appConnected, classNames }], summary: { total,
  connected, notConnected } }` — ism tartibida. Telefon, e-pochta, login, rasm va faollik — yo'q.
- `GET /leader/staff/:id` → `{ id, fullName, position, role, active, appConnected, suspension: { reason, at } | null,
  homeroomClasses: [{ id, name }], teaching: [{ classId, className, subject }] }`. Bitta o'qituvchining faollik sonlari
  qaytarilmaydi («Ustoz kafolati» saqlanadi — egasi qarori, 2026-12-07).
- `POST /leader/staff` — `{ fullName, position, phone, role: TEACHER | HOMEROOM, classIds (≥ 1), subject? }` → `201 { staff
  (varaq), activation: { code, qrPayload, kind: FIRST, expiresAt, staff, school } }` (72 soat, bir martalik). Boshqa rol —
  `400 role: LEADER_ROLE_PANEL_ONLY` (rahbar rollari — faqat panelda, psixolog — faqat operator). `subject` —
  o'qituvchining yangi yuklamalariga.
- `POST /leader/staff/:id/suspend` — `{ reason }` (1–300 belgi) → `200` varaq: xodim faolsizlanadi, barcha sessiyalari
  yopiladi, telefoni tozalanadi (U06), sabab varaqda va auditda (`staff.deactivate`). `POST /leader/staff/:id/resume` →
  `200` varaq (sabab tozalanadi). O'zini — `409`.
- `POST /staff/:id/mobile-revoke` → `{ revoked }` (ilovadan chiqarish, telefon tozalanadi) va `POST /staff/:id/app-code`
  (ulanish kodi qayta) — panel yo'llari, rahbar telefoniga ham ochiq.
- Qayta tasdiq (U62): yangi xodim, `suspend`, `resume` va `mobile-revoke` — `X-Step-Up` imzosi bilan (imzosiz — `403
  STEP_UP_REQUIRED`; «Qayta tasdiq (U62)» bo'limi). Ulanish kodi (`app-code`) ham qayta tasdiq bilan: kod xodim
  telefonini almashtiradi (eski telefon chiqariladi), ya'ni imzosiz mobile-revoke va hisobni egallash bo'lardi
  (xavfsizlik auditi, 2026-12-08). Ro'yxat va varaq — tasdiqsiz.

## «Bugun» va «Administratsiyaga xabar» (U10, U11)

Ikkalasi telefon (MOBILE) va panel sessiyasida ishlaydi; faqat xodimning o'zi haqida.

- `GET /me/today` → `{ date, weekday, dayOff, bell, lessons, queue, dataIssues }`:
  - `dayOff` — `{ reason: HOLIDAY, name }`, `{ reason: WEEKEND }` yoki `null`; dam olish kunida `lessons` bo'sh.
  - `bell` — qo'ng'iroq bosqichi: `LESSON` / `BREAK` (`periodNo`, `startsAt`, `endsAt`), `BEFORE` (`startsAt`), `AFTER`,
    `DAY_OFF`; hozirgi darsining (bo'lmasa — keyingi, bo'lmasa — oxirgi tugagan; darssiz kunda — bugun ishlaydigan birinchi
    sinfining, rahbarlik sinfi oldin) smenasi bo'yicha; sinfi yo'q xodimda `null`.
  - `lessons[]` — `{ lessonId, classId, className, subject, room, periodNo, start, end, state }`, vaqt bo'yicha; `state` —
    `DONE`, `NOW`, `NEXT` (bittasi), `LATER`. Dars jadvalida shu xodimga tushgan darslar (qo'lda bog'langan yoki dars
    yuklamasidan bir ma'noli topilgan).
  - `queue` — `{ unreadThreads, toReview, earlyExitsToDecide }`; ruxsati yo'q son — `null` (ilova bo'limni ko'rsatmaydi).
  - `dataIssues[]` — `{ kind: ASSIGNMENT_WITHOUT_LESSONS, classId, className, subject }`: dars yuklamasi bor, jadvalda darsi yo'q.
- `GET /me/teaching` → `{ primaryHomework, items: [{ classId, className, grade, subjects, homeroom, anySubject }] }` — uy ishi
  formasi uchun (U20): faqat bugun faol dars yuklamasi va rahbarlik sinflari, sinf tartibida; `subjects` — yuklamadagi fanlar
  (takrorsiz). `anySubject: true` — istalgan fan beriladi (rahbarlik sinfi, fani belgilanmagan yoki `PRIMARY` yuklama).
  Bu xodimning o'z yuklamasi bo'yicha (ilova, MOBILE) server tekshiruvi bilan bir xil; panelda direktor/admin butun maktab
  uchun ishlaydi va istalgan sinfga istalgan fanni beradi. `primaryHomework: false` bo'lsa ilova 1–4-sinfda «Berish»ni ko'rsatmaydi
  (`403 PRIMARY_HOMEWORK_OFF` baribir qaytadi).
- `POST /me/data-issue` → `200 { sent: true }`. Tana: `{ kind, classId?, note? }`, `kind` — `LESSON_MISSING`,
  `ASSIGNMENT_WITHOUT_LESSONS` (ikkalasida `classId` majburiy) yoki `OTHER` (izoh majburiy, sinf ixtiyoriy); `note` ≤ 280
  belgi; `classId` — o'z sinflaridan biri (aks holda `403`). Direktor va admin lentasiga `TEACHER_DATA_ISSUE`; bir kunda shu
  tur va sinf uchun qayta yuborish yangi yozuv qo'shmaydi — vaqtni va izohni yangilaydi (izohsiz yuborilsa, oldingisi qoladi).

## Bildirishnomalar: sokin soatlar va push (U41–U43)

- `GET /me/notify-prefs` → `{ school: { quietFrom, quietTo, quietSunday, quietHolidays }, prefs: { quietFrom?, quietTo?,
  urgentDuringQuiet? } }`. Telefon va panel sessiyasi.
- `PUT /me/notify-prefs` — butun shaxsiy sozlamani almashtiradi (`{}` — yo'q). `quietFrom` va `quietTo` (`HH:MM`) birga yoki
  umuman berilmaydi; ular maktab oynasiga QO'SHILADI (maktabnikini qisqartirmaydi). `urgentDuringQuiet: true` — sokin vaqtda ham
  faqat shoshilinch pushlar keladi. Noto'g'ri yoki ortiqcha maydon — `400`.
- Maktab siyosati panelda: `GET/PUT /settings/notifications` (`settings.manage`). Standart: dushanba–shanba 19:00–07:30,
  butun yakshanba va bayramlar.
- Push yetkazish: shoshilinch (`NOW`) — ish vaqtida darhol; qolgani — joriy dars tugaganda (dars bo'lmasa darhol); sokin
  vaqtda kelganlari — sokin vaqt tugagach bitta ertalabki yig'mada; kuniga ko'pi bilan 8 ta shoshilinch bo'lmagan push.
- Push tarkibi (ilova shu bo'yicha ekran ochadi):
  - oddiy: `data.type = STAFF_PUSH`, `data.kind` (`PARENT_MESSAGE`, `EARLY_EXIT`, `ATTENDANCE_CONFLICT`,
    `HOMEWORK_SUBMITTED`), `data.count`, `data.classId?` va toifaga xos id'lar; sarlavha — toifa, matn — sinf (va soni);
  - yig'ma: `data.type = STAFF_DIGEST`; matn — toifalar soni.
  - uy ishlari: `HOMEWORK_SUBMITTED` — kuniga bitta, o'qituvchining oxirgi darsidan keyin («8-B · 12 ta»); ilova
    «Mening topshiriqlarim» (`pendingReview=true`) ni ochadi.
  - Ism va xabar matni hech qachon yo'q. Android kanali: `ustoz_<kind kichik harfda>`, yig'ma — `ustoz_digest` (ilova
    kanallarni o'zi yaratadi).

## Bildirishnomalar lentasi va o'qilganlik (U44, U17)

- `GET /notifications/feed[?since=<ISO>]` → `[{ id, kind, at, tone, params, subject, href, read }]` — eng yangilari birinchi,
  ko'pi bilan 30 ta; `since` — faqat shundan keyingilari. Telefon va panel bir xil `read` ni ko'radi.
- `POST /notifications/read` — `{ items: [{ id, at }] }` (≤ 100; `at` — lentadagi qiymat): o'qildi. Joyida yangilangan
  bildirishnoma (yangi `at`) yana o'qilmagan bo'ladi.
- `POST /notifications/read-all` → `{ readAt }` — shu paytgacha bo'lganlarning hammasi.
- Ota-ona suhbati (`POST /parent-threads/:id/read`): sokin vaqtda o'qilsa, ota-ona «ko'rildi»ni sokin vaqt tugagach ko'radi;
  javob yozilsa — darhol. Ota-onaning yangi xabari o'qituvchiga `PARENT_MESSAGE` push (`data.threadId`) bo'lib keladi:
  joriy dars tugaganda yoki ertalabki yig'mada.

## Uy ishi (U20–U22)

- `POST /learning/assignments` — `{ materialId: 'written', title, classIds, subjectKey?, dueDate?, note?, estimatedMinutes? }`:
  `subjectKey` — o'qituvchining shu sinfdagi dars yuklamasidagi fan (aks holda `400`); `dueDate` berilmasa — shu fanning
  keyingi darsi (bo'lmasa — keyingi o'quv kuni). 1–4-sinflarga maktab yoqmaguncha `403 PRIMARY_HOMEWORK_OFF` (tugma
  ko'rsatilmaydi). Uni maktab panelida «Sozlamalar → Boshlang'ich sinflarda uy ishi» yoqadi (`settings.manage`,
  `PUT /school/info` ga faqat `{ primaryHomework }` yoki profil bilan birga); holati `GET /school/info` →
  `school.primaryHomework`.
- `GET /learning/my-assignments?page=1&pendingReview=true` → `{ page, pageSize, total, items: [{ id, title, subjectKey,
  classNames, dueDate, note, estimatedMinutes, createdAt, counts: { submitted, accepted, returned } }] }` — faqat o'zimniki,
  eng yangisi birinchi.
- `PATCH /learning/assignments/:id` — `{ title?, note?, dueDate?, estimatedMinutes? }`, faqat muallif; `DELETE` — yumshoq
  o'chirish.
- `GET /learning/assignments/:id/submissions` va `POST /learning/submissions/:id/review` (`{ status: ACCEPTED | RETURNED,
  note }`, qaytarishda izoh majburiy; o'quvchi qayta yuborgan bo'lsa `409`) — telefonda faqat o'z topshirig'i.

## Ota-onalar xabarlari va «Rahbariyatga bildirish» (U15, U16, U55)

- Telefonda ham panel yo'llari, faqat **o'z suhbatlari** (adresat — xodimning o'zi; direktor ham boshqalarnikini
  ko'rmaydi): `GET /parent-threads?status=OPEN|RESOLVED|ALL&search=&page=` (`items`, `counts: { unread, open }`; qatorda
  `preview: { author, text, at, topic }`, `topic` — ota-onaning mavzu ko'rsatgan eng so'nggi xabari mavzusi yoki `null`),
  `GET /parent-threads/summary`, `GET /parent-threads/:id`, `POST /parent-threads/:id/messages` (`{ body, clientMessageId? }`
  — takror yuborish ikkinchi xabar yaratmaydi), `POST /parent-threads/:id/read`, `POST /parent-threads/:id/status`
  (`{ status: 'OPEN' | 'RESOLVED' }`).
- Har suhbatda `escalatedAt` (bildirilmagan — `null`); har xabarda `byName` — xodim xabarini adresatdan boshqa xodim
  (direktor) yozgan bo'lsa, uning ismi (ota-ona ilovasida ham), aks holda `null`.
- `POST /parent-threads/:id/escalate` — «Rahbariyatga bildirish»: adresat shu bitta suhbatni direktor bilan ulashadi.
  Auditga yoziladi, direktorga push (`THREAD_ESCALATED`, `data.threadId`, tanaffusda). Takror bosish — o'zgarishsiz;
  direktorning o'z suhbati — `409`. Xodim haqidagi shikoyat o'sha xodimga yetmaydi: suhbatni faqat adresat ko'radi va
  faqat u bildira oladi.
- Direktor (panel va rahbar rejimi; admin — `403`, boshqa telefon — `403 MOBILE_LEADER_ONLY`):
  - `GET /leader/escalations?status=&page=&search=` — bildirilgan suhbatlar: `items: [{ …suhbat, teacher: { id, fullName },
    preview }]`, `counts: { open }` (adresatning o'qilmaganlari ko'rsatilmaydi). `search` (D06 lupa) — o'quvchi, sinf,
    adresat ustoz yoki ota-ona ismi bo'yicha, apostrof va katta-kichik harf farqsiz; normallashtirilgandan keyin bo'sh —
    oddiy ro'yxat, 1 belgi — `400`. `counts.open` qidiruvga bog'liq emas;
  - `GET /leader/escalations/:id` — xabarlar bilan;
  - `POST /leader/escalations/:id/messages` (`{ body, clientMessageId? }`) — javob suhbatning o'zida: ota-onaga push,
    ustozda o'qilmagan bo'lib ko'rinadi, `byName` — direktor ismi;
  - `POST /leader/escalations/:id/resolve` — «hal qilindi» (✓), ustoz ham ko'radi va kerak bo'lsa qayta ochadi.

## «Sababli» arizalar (U35)

Ota-ona (Parvoz Parents, consumer JWT):

- `POST /api/parent/school/absence-notices` — `{ studentId, fromDate, toDate?, reason: ILLNESS | FAMILY | OTHER, note? }`
  (`toDate` berilmasa — bir kun; `note` ≤ 300, xodimlardan faqat sinf rahbari ko'radi; rasm olinmaydi). Faqat o'z
  bog'langan farzandi (aks holda `404`). Sanalar — o'quvchi smenasining o'quv kunlari, bugundan 3 o'quv kuni orqaga …
  7 o'quv kuni oldinga: `400` `fromDate|toDate: errors.absence.outOfRange`, `…: errors.absence.notSchoolDay`,
  `toDate: errors.form.endBeforeStart`. Faol (PENDING yoki CONFIRMED) ariza bilan ustma-ust — `409 OVERLAP`
  (`noticeId`); sinfsiz o'quvchi — `409 NO_CLASS`; bir o'quvchiga sutkada 10 tadan ko'p — `409 TOO_MANY`.
- `GET /api/parent/school/absence-notices?studentId=` — eng yangisi birinchi (50 ta): `{ id, studentId, studentName,
  className, fromDate, toDate, reason, status, submittedAt, decidedAt, rejectReason, certificateSeenAt, note,
  requestedByMe, history }`. `note` — faqat yuborgan ota-onaga. `history: [{ kind: SUBMITTED | CONFIRMED | REJECTED |
  CERTIFICATE_SEEN, at, by: PARENT | HOMEROOM | SCHOOL | null }]` — ilova «Sinf rahbari tasdiqladi 07:52» kabi yozadi
  (xodim ismi ota-onaga berilmaydi; `SCHOOL` — admin hal qilgan).

Yuborilgan zahoti shu kunlarga «kelmadi» yozilmaydi va ketmaydi (yetkazilmagan «kelmadi» ham qayta yuborilmaydi); sinf
rahbariga push `ABSENCE_NOTICE` (`data.absenceNoticeId`, `NOW` — sokin soatlar baribir hisobga olinadi).

Xodim (panel va telefon; `attendance.correct` — sinf rahbari o'z sinfida, admin butun maktabda; direktor, fan
o'qituvchisi, navbatchi — `403`):

- `GET /attendance/absence-notices?status=&classId=` — kutilayotganlar birinchi, keyin eng yangilari (500 ta); telefonda —
  kutilayotganlar va so'nggi 14 kunda tugaganlar. Har birida ota-ona ko'rinishidagi maydonlar va `guardianName`,
  `decidedByName`, `certificateSeenByName`; `note` — faqat shu sinf rahbariga (boshqalarga `null`).
- `POST /attendance/absence-notices/:id/decision` — `{ approve: true }` (1 bosish) yoki `{ approve: false, rejectReason }`
  (≤ 200, shart — aks holda `400 rejectReason: errors.form.required`); qaror qilingan — `409`. Tasdiq: qamralgan o'quv
  kunlari (bugungacha) davomatda `EXCUSED` (yozuv yo'q bo'lsa — yaratiladi, manba `SYSTEM`; `ABSENT` — tuzatish tarixi
  bilan `EXCUSED`; keldi / kechikdi — tegilmaydi), keyingi kunlar — o'sha kuni cron bilan. `EXCUSED` ni karta ustidan
  yozmaydi (P21a). Ota-onaga qaror pushi (`data.type: school_absence_notice`, `status`, `noticeId`; rad etish sababi —
  faqat ilovada).
- `POST /attendance/absence-notices/:id/certificate` — «ma'lumotnoma ko'rildi» (qog'oz; qayta bosish — o'zgarishsiz; rad
  etilganga — `409`).

Server ichida: `AbsenceNoticesService.covering(schoolId, date, studentIds?)` — shu kunni qamragan faol arizalar
(P29 yo'qlamasi «Sababli» ni oldindan belgilaydi).

## 1-dars yo'qlamasi (U37–U39)

- Maktab rejimi (`GET /settings/attendance` → `{ absenceMode, rollCallWindowMinutes, absenceModeChangedAt }`): `AUTO` —
  yo'qlama yo'q («kelmadi» eshik ma'lumotidan); `SHADOW` — yo'qlama faqat qayd etiladi (o'lchov); `ROLLCALL` — natija
  davomatga yoziladi va «kelmadi» darhol ketadi.
- `GET /attendance/roll-calls/current` → `{ absenceMode, rollCallWindowMinutes, items }`. `items` — men oladigan
  yo'qlamalar: oyna ochiq (`OPEN`) yoki bugun tasdiqlangan (`CONFIRMED`). Har birida `classId`, `className`, `periodNo`,
  `lessonStart`, `closesAt`, `doorData` (sinfda bugun kimdir eshikdan kirganmi) va `students: [{ id, name, entered,
  recordStatus, outcome }]` — `outcome` standart (eshikdan) yoki tasdiqlangan natija: `IN_CLASS`, `LATE`, `ABSENT`,
  `NOT_IN_CLASS`, `EXCUSED`. AUTO rejimida `items: []`.
- Oluvchi — 1-darsning o'qituvchisi (dars jadvalidagi bog'lanish yoki dars yuklamasi); aniqlanmasa (bo'lingan guruh,
  bog'lanmagan dars) — sinf rahbari. Boshqa xodim — `403`.
- `POST /attendance/roll-calls` — `{ classId, marks: [{ studentId, mark }] }`, faqat istisnolar. Belgilar: kirmaganga
  `IN_CLASS` / `LATE` / `ABSENT`, kirganga `IN_CLASS` / `NOT_IN_CLASS` (boshqasi — `400`); «Sababli» o'zgarmaydi. `201` —
  yo'qlama ko'rinishi. Xatolar (`409`): `ROLLCALL_OFF` (AUTO), `ROLLCALL_NOT_OPEN`, `ROLLCALL_CLOSED`, `ROLLCALL_TAKEN`
  (bugun tasdiqlangan).
- «Tasdiqlash · N kelmadi» dan keyingi 10 soniyalik «ortga qaytarish» — ilovada: so'rov 10 soniya kechiktirib yuboriladi.
- `NOT_IN_CLASS` — davomat ziddiyati (`kind: 'NOT_IN_CLASS'`, `GET /attendance/conflicts`, `.../resolve`), sinf rahbariga
  push darhol.
- Mavjud yozuv ustidan yozilmaydi («Sababli», sinf rahbari tuzatishi, eshikdan kirish). Yagona istisno — «kelmadi» cron'i
  yozgan `ABSENT` (`SYSTEM`): «Darsda» / «Kechikdi» uni tuzatadi (holat tarixida «1-dars yo'qlamasi», ota-onaga odatdagi
  xabar).
- U40: ROLLCALL'da «kelmadi» cron'i tasdiqlanmagan sinfni oyna yopilguncha kutadi — max(oyna oxiri, cron vaqti); keyin
  eshik ma'lumoti bo'yicha. SHADOW — AUTO kabi.

### Pushlar, o'rinbosarlar, «darsda yo'q» (U37, U39, Q03 — P29c)

- Push `ROLLCALL` (NOW; Android kanali `ustoz_rollcall` — ilova uni yaratishi kerak; `data: { type: 'STAFF_PUSH', kind: 'ROLLCALL',
  classId, step: 'START' | 'REMINDER', count }`):
  SHADOW / ROLLCALL rejimida oluvchiga 1-dars boshida, yo'qlama olinmasa — +10 da eslatma (sarlavha «1-dars yo'qlamasi»,
  matn — sinf nomi). Tasdiqlansa, oyna yopilsa yoki oluvchi almashsa — hali yuborilmagani bekor qilinadi. Push bosilganda
  ilova `GET /attendance/roll-calls/current` ni ochadi.
- Oluvchi tartibi: panelda tayinlangan o'rinbosar → darsning o'qituvchisi → sinf rahbari. O'rinbosarning `current`
  ro'yxatida o'sha kuni u o'tadigan sinf ham bor (sinf uning yuklamasida bo'lmasa ham).
- O'rinbosarlar — faqat panel (`timetable.manage`; sinf rahbari — o'z sinfi):
  `GET /timetable/substitutions?classId=` → `{ items: [{ id, classId, className, date, periodNo, subject, staffId,
  staffName }], staff: [{ staffId, fullName }] }` (bugundan boshlab); `POST /timetable/substitutions`
  `{ classId, date, periodNo, staffId }` → `201`; `DELETE /timetable/substitutions/:id` (jurnalda). Xatolar: `400`
  `date: errors.substitution.outOfRange` (bugundan +60 kungacha), `date: errors.substitution.notSchoolDay`,
  `periodNo: errors.substitution.noLesson` (jadvalda shu kuni bunday dars yo'q), `staffId: errors.substitution.staff`
  (faol o'qituvchi, sinf rahbari, rahbariyat yoki navbatchi); `409` — darsda o'rinbosar bor yoki o'tgan kunnikini o'chirish.
- «Darsda yo'q» (`NOT_IN_CLASS` ziddiyati): sinf rahbariga push darhol (`ATTENDANCE_CONFLICT`); navbatchi, sinf rahbari va
  rahbariyat lentasida (`GET /notifications/feed`) `kind: 'STUDENT_NOT_IN_CLASS'`, `params: { studentName, className, time }`
  — ziddiyat ochiq ekan (hal bo'lsa tushadi; fan o'qituvchisida yo'q). 15 daqiqada hal bo'lmasa — ota-onaga bir marta
  (Parents: `data: { type: 'school_attendance', kind: 'NOT_IN_CLASS', studentId, date }`; matn: «Vali 07:52 da maktabga
  kirgan, 1-darsda yo'q. Sinf rahbari aniqlamoqda.» — vaqt maktabga kirgan payti).

## Qayta tasdiq (U62)

Sezgir amallarda ilova avval barmoq izi yoki PIN so'raydi, keyin so'rovni **qurilma kaliti** bilan imzolaydi (refresh
imzolaydigan o'sha kalit). Server imzoni tekshiradi, shuning uchun o'g'irlangan access token yolg'iz o'zi bunday amalni
bajara olmaydi. Faqat telefonda; panel o'zgarmaydi.

- Sarlavha: `X-Step-Up: <timestamp>.<nonce>.<imzo>`. `timestamp` — ms (Unix), `nonce` — `[A-Za-z0-9_-]{16,64}`, imzo — ECDSA
  P-256 / SHA-256, DER yoki `r‖s`, base64 yoki base64url.
- Imzolanadigan matn (UTF-8, qatorlar `\n` bilan):

  ```
  parvoz-ustoz-step-up/v1
  <sessionId>
  <METHOD> <yo'l, query'siz — masalan /api/school/cards/<id>/block>
  <timestamp>
  <nonce>
  ```

- Nonce bir martalik; vaqt server vaqtidan ±5 daqiqa (refresh bilan bir xil). Nonce imzo to'g'ri chiqqach, amaldan oldin
  sarflanadi: server xatosi (5xx) yoki javob kelmasa — o'sha `Idempotency-Key` bilan qayta yuboring; saqlangan natija
  bo'lmasa, yangi tasdiq so'raladi.
- Javobi yo'qolgan so'rovni **o'sha `Idempotency-Key` va o'sha sarlavha** bilan qayta yuboring — saqlangan javob keladi,
  barmoq izi qayta so'ralmaydi. Yangi `Idempotency-Key` — yangi tasdiq.
- Imzo so'rov tanasini qamramaydi (JSON baytlari kanonik emas); tana TLS bilan himoyalangan, amal va yozuv esa yo'l orqali
  bog'langan.
- Qayta tasdiqli yo'llar: `POST /cards/:id/block`, `POST /school-mode/emergency/off`,
  `POST /leader/payments/verifications/:id/answer` va `/close` (to'lov tasdig'i), `POST /staff/:id/mobile-revoke` (ilovadan
  chiqarish), `POST /leader/staff/:id/suspend` va `/resume`, `POST /leader/staff` (yangi xodim — R5), `POST /leader/announcements`
  (maktab e'loni — R4b), `POST /staff/:id/app-code` (ulanish kodi), `POST /attendance/early-exits/:id/decision` (erta
  ketish qarori — U32; tanadagi `confirm` endi yetarli emas), `POST /auth/deletion-request` (hisobni o'chirish — U08).
  Favqulodda rejimni yoqish — istisno.

| HTTP | code | Ilova nima qiladi |
| --- | --- | --- |
| 403 | `STEP_UP_REQUIRED` | Barmoq izi / PIN so'raydi, imzolab qayta yuboradi |
| 403 | `STEP_UP_INVALID` | Tasdiq yaroqsiz (imzo, takror yoki vaqt; vaqtda `serverTime` bor — soat farqini hisobga oladi): qaytadan tasdiq |

