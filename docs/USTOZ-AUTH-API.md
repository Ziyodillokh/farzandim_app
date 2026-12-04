# «Parvoz Ustoz» — kirish va sessiya API

TZ: U02, U03, U05, U06, U07 (P11). Prefiks — `/api/school`. Ilova tokenlarni **so'rov va javob tanasida** oladi va yuboradi
(cookie yo'q). Ikkala token ham `flutter_secure_storage`da saqlanadi.

Faollashtirish kodi bilan ulanish (U01, `POST /auth/mobile/activate`) — P12 da qo'shiladi; bu hujjat o'shanda kengayadi.

## Qurilma kaliti

- Ilova birinchi ulanishdan oldin **P-256** kalit juftini yaratadi. Android'da bu Keystore (bor bo'lsa StrongBox), iOS'da
  Secure Enclave. Yopiq kalit eksport qilinmaydi.
- Ochiq kalit serverga base64 (yoki base64url) ko'rinishida ketadi. Server ikki shaklni qabul qiladi:
  - SPKI DER — Android'dagi `PublicKey.getEncoded()`;
  - 65 baytli `04‖X‖Y` — iOS'dagi `SecKeyCopyExternalRepresentation`.
- Kalit yo'qolsa (ilova o'chirib qayta o'rnatilsa), sessiya ham yo'qoladi: xodim qayta ulanadi.

## `POST /auth/mobile/login` — zaxira kirish

```json
{
  "school": "24-maktab",
  "username": "n.rahimova",
  "password": "••••••••••",
  "totp": "123456",
  "device": { "publicKey": "MFkwEwYH…", "platform": "ANDROID", "name": "Samsung Galaxy A14", "appVersion": "1.0.0" }
}
```

`200`:

```json
{ "accessToken": "eyJ…", "expiresIn": 900, "refreshToken": "<sessionId>.<sir>", "sessionId": "<uuid>", "me": { … } }
```

- `me` — `/auth/me` bilan bir xil shakl. Telefonda `scope` doim `OWN_CLASS`. `permissions` va `classes` faqat xodimning
  vakolatidan olinadi (quyida «Telefonda huquq»).
- Xodimning boshqa telefondagi sessiyasi yopiladi: bitta xodimga bitta telefon.

Xatolar (`code`):

| HTTP | code | Ilova nima qiladi |
| --- | --- | --- |
| 400 | `VALIDATION` | Forma xatosi. `device.publicKey: errors.mobile.deviceKey` — kalit yaroqsiz |
| 401 | `INVALID_CREDENTIALS` | «Login yoki parol noto'g'ri» |
| 401 | `TOTP_REQUIRED` / `TOTP_INVALID` | 6 xonali kodni so'raydi |
| 403 | `TOTP_SETUP_REQUIRED` | «Avval Maktab panelida 2FA ni yoqing» |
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
5. 2FA vebda o'chirilsa, parol almashtirilsa yoki admin parolni tiklasa, telefon sessiyasi yopiladi (`SESSION_REVOKED`).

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

## «Qurilmalarim» (E28)

- `GET /auth/sessions` → `{ items: [{ id, channel, deviceName, devicePlatform, appVersion, userAgent, createdAt, lastUsedAt, current }] }`
  — o'z faol sessiyalari (panel va ilova). Sir, kalit va IP qaytmaydi.
- `DELETE /auth/sessions/:id` → `204` — o'z sessiyasini yopadi. Joriy sessiyani yopish — ilovadan chiqish.
  Boshqa xodimning sessiyasi uchun `404` qaytadi.

## Panel: «Ilovadan chiqarish»

`POST /staff/:id/mobile-revoke` → `{ revoked: n }`. Ruxsat — `staff.appAccess` (direktor, admin). Direktorni faqat
direktor chiqaradi. Telefon keyingi aloqada `SESSION_REVOKED` oladi. Push orqali darhol tozalash (`STAFF_SESSION_WIPE`)
P17 da qo'shiladi.

## Telefonda huquq (U07)

- Telefondagi huquq — **rol ruxsati VA vakolat** kesishmasi:
  - dars yuklamasi yoki rahbarlik fan o'qituvchisi ruxsatlarini beradi;
  - rahbarlik sinf rahbari ruxsatlarini beradi, faqat o'sha sinfda.
- Telefonda hech kim butun maktab doirasida emas. Masalan, 8-B da dars beradigan direktor telefonda faqat 8-B ni ko'radi.
- Veb paneldagidan ko'p huquq telefonda hech qachon bo'lmaydi.
- Psixologga va hech qanday vakolati yo'q xodimga MOBILE sessiya berilmaydi.
