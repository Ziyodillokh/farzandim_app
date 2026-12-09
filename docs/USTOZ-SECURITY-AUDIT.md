# «Parvoz Ustoz» mobil API — xavfsizlik auditi

Sana: 2026-12-08.

Ko'lam:
- `backend/src/school/auth/mobile-routes.ts` dagi barcha yo'llar (`self`, `permission`, `leader`, `stepUp`);
- kirish va sessiya: zaxira kirish, ulanish kodi, imzolangan refresh, qayta tasdiq;
- rahbar sessiyasi;
- mobil javob himoyasi;
- xodim pushlari.

Usul — kodni o'qish. To'rtta mustaqil ko'rib chiqish o'tkazildi: kirish va sessiya, o'qituvchi yo'llari, rahbar yo'llari, pushlar. Har topilma kod bilan qayta tekshirilgan.

**Xulosa: CRITICAL yo'q, maktablararo IDOR yo'q.** HIGH — 5 ta. Ularning hammasi va MEDIUM'larning bir qismi shu audit PR'ida tuzatildi. Qolganlari quyida holati bilan.

## Mustahkam qismlar

- Guard har so'rovda aktorni bazadan qayta quradi. Har so'rovda tekshiriladi:
  - sessiya yopilgan yoki muddati o'tganmi;
  - xodim faolmi, `tokenVersion`;
  - maktab holati va `ustozEnabled`;
  - `@MobileAllowed` ro'yxati;
  - rahbar sessiyasi (rol + 2FA);
  - psixolog — `MOBILE_PANEL_ONLY`.
- Refresh tartibi: sessiya → vaqt → qurilma imzosi → nonce → sir → xodim holati, keyin rotatsiya. Noma'lum sir to'g'ri imzo bilan kelsa — sessiya yopiladi.
- Ulanish kodi: urinishlar atomik band qilinadi, kod faqat HMAC sifatida saqlanadi, solishtirish doimiy vaqtda.
- Har id maktab doirasida qidiriladi. Telefonda huquq faqat vakolatdan (dars yuklamasi yoki rahbarlik); rahbarda — tor to'plam.
- Demo tekshiruvchi ozodligi (2FA siz, bir necha telefon) faqat `storeReviewer` + `School.isDemo` bo'lsa ishlaydi. Bu belgilarni API orqali o'rnatib bo'lmaydi.
- Xodim pushlarida qulf ekranida faqat toifa, sinf va soni chiqadi; `data` da faqat id'lar (zod chegarasi bilan).
- Xodim boshiga so'rov va yozish limitlari (P07) telefon yo'llarida ham ishlaydi.

## Topilmalar

Holat:
- **tuzatildi** — shu audit PR'ida, test bilan;
- **keyin** — alohida ish;
- **qaror** — egasi yoki siyosat qarori bilan qoldirildi.

### HIGH

| # | Joy | Ssenariy | Tuzatish | Holat |
| --- | --- | --- | --- | --- |
| H1 | `mobile/staff-app-access.controller.ts` — `POST /staff/:id/app-code` | O'g'irlangan rahbar access token'i bilan (15 daqiqa, qurilma kalitisiz) istalgan o'qituvchining ulanish kodini olish mumkin. Kod eski telefonni chiqaradi, hujumchining qurilmasi ulanadi. O'qituvchiga 2FA yo'q — natija 30 kunlik egallash | `@StepUp()`, manifestda `stepUp: true` | tuzatildi |
| H2 | `attendance/attendance-history.controller.ts` — `POST /attendance/early-exits/:id/decision` | Bolani maktabdan chiqarishga ruxsat faqat klient yuboradigan `confirm: true` bilan beriladi — o'g'irlangan token yetarli | `@StepUp()`; `confirm` sxemada qoladi, lekin imzo shart | tuzatildi |
| H3 | `leader-mobile/leader-reports.service.ts` — `GET /leader/audit` | `?actorId=<o'qituvchi>` bilan bitta o'qituvchining har amali va vaqti (davomat, xabar, kirish) chiqadi — «Ustoz kafolati»ga zid | `actorId` va `search` filtri yo'q, AUTH moduli chiqmaydi, rahbar bo'lmagan aktor — rol yorlig'i | tuzatildi |
| H4 | `insights/leader-attendance.service.ts` — `GET /leader/attendance` | Sinf qatorida sinf rahbari ismi «yo'qlama kechikdi» belgisi yonida turadi. Bu egasining 2026-12-07 qaroriga zid (faqat sinf darajasida) | Ro'yxat qatoridan `homeroomName` olib tashlandi | tuzatildi |
| H5 | `attendance/attendance-view.ts`, `attendance-board.service.ts` — `GET /attendance/classes/:id/today` | Fan o'qituvchisi telefoni boshqa oilaning erta ketish sababini (`corrections[].reason`) ko'radi | Telefonda sabab va `byStaffId` faqat `attendance.correct` doirasida | tuzatildi |

### MEDIUM

| # | Joy | Ssenariy | Tuzatish | Holat |
| --- | --- | --- | --- | --- |
| M1 | `POST /auth/deletion-request` (MOBILE) | Parol ham, imzo ham yo'q: o'g'irlangan token hisobni darhol faolsizlantiradi | `@StepUp()` | tuzatildi |
| M2 | `insights/notifications.service.ts` — lentadagi erta ketishlar | Sinf rahbari o'zi dars beradigan boshqa sinfning erta ketish sababini lentada ko'radi; telefonda o'tgan kunlar ham chiqadi | Telefonda `attendance.earlyExit` doirasi, sabab har qator uchun alohida, faqat bugun | tuzatildi |
| M3 | `leader-mobile/leader-views.ts` — `leaderCare` | 10 dan kam javobda `respondents`, `invited`, `participation` ko'rinadi (kichik kesim) | 10 dan kam bo'lsa — ular ham `null` | tuzatildi |
| M4 | `auth/mobile-response.interceptor.ts` | Ro'yxatda `pushToken`, `devicePublicKey`, `authorization`, `jwt`, `apiKey` yo'q; qiymatlar (imzoli havola `sig=`, `X-Amz-Signature=`) tekshirilmaydi | Kalitlar (`pushToken`, `devicePublicKey`, `authorization`, `jwt`, `apiKey`, matnli `*token*`) va `X-Amz-Signature=` qiymat skani qo'shildi. `sig=` bloklanmaydi: o'z uy ishi rasmlarimiz havolasi (`/homework/photos/:id?exp=&sig=`) telefonda kerak | tuzatildi |
| M5 | `common/idempotency/*` | Saqlangan javob qayta tasdiqdan oldin qaytadi, kalit esa xodim bo'yicha, sessiya bo'yicha emas. Kalitni bilgan boshqa sessiya stepUp amalining javobini imzosiz o'qiy oladi (masalan, yangi xodimning vaqtinchalik paroli). UUID kalitni topish amalda qiyin | stepUp yo'llarida kalit va izni sessiyaga bog'lash | keyin |
| M6 | `mobile/mobile-refresh-throttler.guard.ts` | «IP» limiti aslida body'dagi UUID bo'yicha ishlaydi. Tasodifiy UUID bilan cheksiz autentifikatsiyasiz so'rov yuborish mumkin (yuklama) | IP bo'yicha alohida tracker | keyin |
| M7 | `auth/school-credentials.service.ts` | 5 ta noto'g'ri urinish bilan istalgan hisobni 15 daqiqaga qulflash mumkin. `429 LOCKED` login mavjudligini bildiradi | Siyosat qarori: qulf saqlanadi (bruteforce'ga qarshi); enumeratsiya faqat maktab kodi + login bilan mumkin | qaror |
| M8 | `leader-mobile/leader-announcements.service.ts` — `GET /leader/announcements` | Sinf rahbarlari yuborgan e'lonlar muallif nomi va o'qilganlik statistikasi bilan chiqadi | Faqat rahbar e'lonlari yoki muallif niqobi | keyin |
| M9 | `mobile/staff-push.service.ts` — wipe | Wipe push yetkazilmasa ham token o'chiriladi, qayta urinish yo'q. Muddati o'tgan sessiyalar tokeni hech qachon tozalanmaydi | Faqat yetkazilganda tozalash; tungi tozalash | keyin |
| M10 | `PUT /auth/mobile/push-token` | O'g'irlangan token bilan sessiyaga o'z FCM tokenini yozish mumkin — pushlar hujumchiga boradi. Pushlarda matn yo'q, ta'sir kichik | Takroriy almashtirishda qayta tasdiq yoki limit | keyin |

### LOW

| # | Joy | Izoh | Holat |
| --- | --- | --- | --- |
| L1 | ulanish kodi xatolari | `INVALID` / `USED` / `EXPIRED` / `LOCKED` farqlanadi; kodni ko'rgan odam uni qulflay oladi | keyin |
| L2 | `mobile-version.policy.ts` | `X-App-Version` sarlavhasisiz so'rov versiya to'sig'idan o'tadi | keyin |
| L3 | idempotentlik | `SCHOOL_DATA_KEY` bo'lmasa jim o'chadi; 2 daqiqadan uzoq ishlov ikki marta bajarilishi mumkin | keyin |
| L4 | qayta tasdiq | Imzo so'rov tanasini qamramaydi (yo'l va bir martalik nonce bilan bog'langan) | qaror |
| L5 | telefon yozish yo'llari | `Idempotency-Key` / `clientMessageId` ixtiyoriy — qayta urinishda dublikat bo'ladi (topshiriq, erta ketish, ota-onaga javob) | keyin |
| L6 | `staff-threads.service.ts` | Ota-ona suhbatiga kirish joriy vakolatga bog'lanmagan: sinfdan olingan o'qituvchi eski suhbatlarni ko'radi | keyin |
| L7 | uy ishi rasmlari | Imzoli havola 1–2 soat amal qiladi | keyin |
| L8 | telefon lentasi | O'qituvchi lentasida tur bo'yicha oq ro'yxat yo'q. Bugun xavfsiz, lekin kelajakdagi xatodan himoya yo'q | keyin |
| L9 | davomat sinf ko'rinishi | Telefonda `studentCode` (kiosk QR) va `device` ortiqcha | keyin |
| L10 | `POST /notifications/read` | Lentada yo'q kalitlar ham yoziladi | keyin |
| L11 | xodim pushlari | Noma'lum turda xom nom va mos kelmaydigan kanal chiqadi; `register` boshqa sessiyaning tokenini qiymat bo'yicha oladi | keyin |
| L12 | `staff.service.ts` resume | To'xtatilgan xodimni qayta faollashtirish hisobni o'chirish so'rovini jim bekor qiladi | keyin |
| L13 | favqulodda rejimni yoqish | Qayta tasdiqsiz (egasi istisnosi: tezlik muhim) | qaror |
| L14 | `GET /leader/audit` — `summary` | Rahbar bo'lmagan aktor ismi niqoblanadi, lekin ba'zi xulosalarda xodim mavzu sifatida nomlanadi (xodim davomati tuzatildi, xodim kartasi, dars yuklamasi o'tkazildi) — bu rahbar amallari, panel bilan bir xil | qaror |
| L15 | `homeroomName` boshqa rahbar ko'rinishlarida | `/school-mode/overview`, o'quvchi kartasi va sinf ko'rinishida sinf rahbari ismi bor (sinfni tanish uchun); «yo'qlama kechikdi» belgisi bilan bir qatorda emas | qaror |

### Egasi tasdig'i kerak

- Ota-ona ilovasida xodim javobi matni (180 belgigacha) qulf ekranida ko'rinadi; psixolog javobi yashirilgan. Direktor javobi yoki ziddiyatli suhbatlar uchun ham yashirish kerakmi?
- Ota-onaga xodimning «ko'rdi» vaqti boradi (sokin soatlardan keyin). Bu bitta o'qituvchining javob tezligi signali — «Ustoz kafolati»ga mosmi?

## Ilova uchun

- Yangi qayta tasdiqli yo'llar — ilova ularni `X-Step-Up` imzosi bilan yuboradi (ekranlar bosqichida):
  - `POST /staff/:id/app-code`;
  - `POST /attendance/early-exits/:id/decision`;
  - `POST /auth/deletion-request`.
- Yangi push kanallari: `ustoz_announcement`, `ustoz_thread_escalated`.
