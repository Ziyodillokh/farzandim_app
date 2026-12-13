// «Parvoz Ustoz» ilovasi (MOBILE sessiya) chaqira oladigan yo'llar — TZ P06. Ro'yxat QOTIRILGAN:
// `test/e2e/school-mobile-routes.e2e-spec.ts` ilovadagi barcha `@MobileAllowed()` yo'llarni topadi va aynan shu ro'yxat
// bilan solishtiradi. Yangi mobil yo'l faqat shu faylga ham yozilganda o'tadi — ko'rib chiqishda telefonga nima
// ochilayotgani bir joyda ko'rinadi. `permission` yo'l AT-S4 matritsasiga ham qo'shiladi (`school-scope-matrix.e2e-spec.ts`,
// `PROBES[].mobileRoute`) — aks holda test qizaradi (TZ P08).

/**
 * `self` — xodimning o'zi haqida (ruxsatsiz); `permission` — yo'l `@SchoolPermissions(...)` bilan himoyalangan bo'lishi
 * shart; `leader` — faqat rahbar sessiyasiga (`@MobileAllowed('leader')`, TZ U52), ruxsat bilan ham himoyalangan va
 * rahbar matritsasida (`school-leader-mobile.e2e-spec.ts`, `LEADER_PROBES`).
 */
export type MobileRouteAccess = 'self' | 'permission' | 'leader';

/** `stepUp` — telefonda qayta tasdiq imzosi shart (`@StepUp()`, TZ U62): testda dekorator bilan solishtiriladi. */
export const MOBILE_ROUTES: ReadonlyArray<{ route: string; access: MobileRouteAccess; stepUp?: true }> = [
  { route: 'GET /api/school/auth/me', access: 'self' },
  // «Qurilmalarim» (TZ U06): faqat o'z sessiyalari.
  { route: 'GET /api/school/auth/sessions', access: 'self' },
  { route: 'DELETE /api/school/auth/sessions/:id', access: 'self' },
  // Push tokeni joriy sessiyaga (TZ P17).
  { route: 'PUT /api/school/auth/mobile/push-token', access: 'self' },
  // Hisobni o'chirish so'rovi (TZ U08; do'kon talabi — ilova ichidan).
  { route: 'POST /api/school/auth/deletion-request', access: 'self', stepUp: true },
  // «Bugun» va «Administratsiyaga xabar» (TZ U10, U11): faqat o'z darslari, navbati va xabari.
  { route: 'GET /api/school/me/today', access: 'self' },
  // «Hafta»: tanlangan haftaning o'z darslari (o'rinbosarlik va bayram bilan) — faqat o'zi.
  { route: 'GET /api/school/me/week', access: 'self' },
  { route: 'GET /api/school/me/teaching', access: 'self' },
  { route: 'POST /api/school/me/data-issue', access: 'self' },
  // Sokin soatlar (TZ U41): maktab siyosati (faqat ko'rish) va o'z sozlamasi.
  { route: 'GET /api/school/me/notify-prefs', access: 'self' },
  { route: 'PUT /api/school/me/notify-prefs', access: 'self' },
  // Bildirishnomalar lentasi va o'qilganlik (TZ U44): o'z lentasi (ruxsat va vakolat doirasida), o'z belgilari.
  { route: 'GET /api/school/notifications/feed', access: 'self' },
  { route: 'POST /api/school/notifications/read', access: 'self' },
  { route: 'POST /api/school/notifications/read-all', access: 'self' },
  // Uy ishi (TZ U20–U22): berish — sinf doirasida (AT-S4); qolganlari — faqat o'z topshirig'i (muallif).
  { route: 'POST /api/school/learning/assignments', access: 'permission' },
  { route: 'GET /api/school/learning/my-assignments', access: 'self' },
  { route: 'PATCH /api/school/learning/assignments/:id', access: 'self' },
  { route: 'DELETE /api/school/learning/assignments/:id', access: 'self' },
  { route: 'GET /api/school/learning/assignments/:id/submissions', access: 'self' },
  { route: 'POST /api/school/learning/submissions/:id/review', access: 'self' },
  // Davomat (TZ P21, U29–U32): sinf ro'yxati, belgilash (`expectedStatus`), tuzatish (bugun + 3 o'quv kuni), erta
  // ketish (ro'yxat — faqat bugungi va rahbar sinfi; qaror — PIN / biometrikadan keyingi qayta tasdiq imzosi va rad etish
  // sababi bilan).
  { route: 'GET /api/school/attendance/classes/:id/today', access: 'permission' },
  { route: 'POST /api/school/attendance/mark', access: 'permission' },
  { route: 'POST /api/school/attendance/corrections', access: 'permission' },
  { route: 'GET /api/school/attendance/early-exits', access: 'permission' },
  { route: 'POST /api/school/attendance/early-exits', access: 'permission' },
  { route: 'POST /api/school/attendance/early-exits/:id/decision', access: 'permission', stepUp: true },
  // «Sababli» arizalar (TZ U35): sinf rahbari sinfi — ro'yxat, qaror (tasdiq 1 bosishda, rad etish sabab bilan),
  // «ma'lumotnoma ko'rildi».
  { route: 'GET /api/school/attendance/absence-notices', access: 'permission' },
  { route: 'POST /api/school/attendance/absence-notices/:id/decision', access: 'permission' },
  { route: 'POST /api/school/attendance/absence-notices/:id/certificate', access: 'permission' },
  // 1-dars yo'qlamasi (TZ U37–U40): faqat o'zi oladigan yo'qlamalar — darsga bog'langan o'qituvchi yoki sinf rahbari
  // (servis tekshiradi, boshqa xodimga 403).
  { route: 'GET /api/school/attendance/roll-calls/current', access: 'self' },
  { route: 'POST /api/school/attendance/roll-calls', access: 'self' },
  // Ziddiyatlar navbati (TZ U31): bugungi ochiqlar va 1–2 bosishda hal qilish — sinf rahbari sinfi.
  { route: 'GET /api/school/attendance/conflicts', access: 'permission' },
  { route: 'POST /api/school/attendance/conflicts/:id/resolve', access: 'permission' },
  // Ota-onalar xabarlari (TZ U15, U16): faqat o'z suhbatlari (adresat — o'zi), «Rahbariyatga bildirish» — adresat.
  { route: 'GET /api/school/parent-threads', access: 'self' },
  { route: 'GET /api/school/parent-threads/summary', access: 'self' },
  { route: 'GET /api/school/parent-threads/:id', access: 'self' },
  { route: 'POST /api/school/parent-threads/:id/messages', access: 'self' },
  { route: 'POST /api/school/parent-threads/:id/read', access: 'self' },
  { route: 'POST /api/school/parent-threads/:id/status', access: 'self' },
  { route: 'POST /api/school/parent-threads/:id/escalate', access: 'self' },
  // «Rahbar» rejimi (TZ U52–U62) — faqat rahbar sessiyasiga.
  // «Boshqaruv» (U57): School Mode holati — butun maktab; favqulodda rejimni yoqish — qayta tasdiqsiz (tezlik muhim),
  // o'chirish — qayta tasdiq bilan (haqiqiy favqulodda holatni bekor qiladi).
  { route: 'GET /api/school/school-mode/overview', access: 'leader' },
  { route: 'POST /api/school/school-mode/emergency', access: 'leader' },
  { route: 'POST /api/school/school-mode/emergency/off', access: 'leader', stepUp: true },
  // «Istisnolar · N»: ro'yxat (kim, qachongacha, nega, kim berdi); bekor qilish — qayta tasdiq bilan (U62). Yaratish — panelda.
  { route: 'GET /api/school/school-mode/exceptions', access: 'leader' },
  { route: 'POST /api/school/school-mode/exceptions/:id/revoke', access: 'leader', stepUp: true },
  // «Eslatmalar · N faol»: faqat ko'rish (faol va kelgusi); yaratish / tahrirlash — panelda.
  { route: 'GET /api/school/leader/reminders', access: 'leader' },
  // O'quvchi kartasi (U59): kartalar va vasiylar; kartani bloklash — qayta tasdiq bilan (U62).
  { route: 'GET /api/school/leader/students', access: 'leader' },
  { route: 'GET /api/school/leader/students/summary', access: 'leader' },
  { route: 'GET /api/school/leader/students/:id', access: 'leader' },
  { route: 'POST /api/school/cards/:id/block', access: 'leader', stepUp: true },
  // «Maktab» bosh sahifasi va davomat (U53, U54): yig'ma (oldingi o'quv kuni shu soatiga nisbatan trend bilan), «Diqqat»,
  // sinflar, bugun kechikkan / kelmagan o'quvchilar (butun maktab, sahifalab), kim yo'q va vasiy telefoni.
  { route: 'GET /api/school/leader/home', access: 'leader' },
  { route: 'GET /api/school/leader/attendance', access: 'leader' },
  { route: 'GET /api/school/leader/attendance/students', access: 'leader' },
  { route: 'GET /api/school/leader/attendance/classes/:id', access: 'leader' },
  // «To'lovlar» (U60): oy holati, oilalar, ota-ona cheklari (rasm — Bearer bilan proksi), javob / yopish — faqat direktor, qayta tasdiq bilan (U62).
  { route: 'GET /api/school/leader/payments/summary', access: 'leader' },
  { route: 'GET /api/school/leader/payments', access: 'leader' },
  { route: 'GET /api/school/leader/payments/verifications', access: 'leader' },
  { route: 'GET /api/school/leader/payments/verifications/:id/receipt', access: 'leader' },
  { route: 'POST /api/school/leader/payments/verifications/:id/answer', access: 'leader', stepUp: true },
  { route: 'POST /api/school/leader/payments/verifications/:id/close', access: 'leader', stepUp: true },
  // «Hisobotlar» (U61): hafta / oy / chorak, e'tibor talab sinflar, kayfiyat faqat umumiy; audit (kanali bilan).
  { route: 'GET /api/school/leader/reports', access: 'leader' },
  { route: 'GET /api/school/leader/audit', access: 'leader' },
  // «Xodimlar» (U58): ro'yxat, varaq (faollik sonlarisiz — «Ustoz kafolati»), yangi xodim + QR, to'xtatish / qayta
  // faollashtirish (direktor), ilovadan chiqarish va ulanish kodi (mavjud panel yo'llari).
  { route: 'GET /api/school/leader/staff', access: 'leader' },
  { route: 'GET /api/school/leader/staff/:id', access: 'leader' },
  { route: 'POST /api/school/leader/staff', access: 'leader', stepUp: true },
  { route: 'POST /api/school/leader/staff/:id/suspend', access: 'leader', stepUp: true },
  { route: 'POST /api/school/leader/staff/:id/resume', access: 'leader', stepUp: true },
  { route: 'POST /api/school/staff/:id/mobile-revoke', access: 'leader', stepUp: true },
  { route: 'POST /api/school/staff/:id/app-code', access: 'leader', stepUp: true },
  // E'lonlar (U56): butun maktab / sinflar (vasiylarga — tanaffusda) yoki xodimlarga; «Shoshilinch» — faqat direktor.
  { route: 'GET /api/school/leader/announcements', access: 'leader' },
  { route: 'GET /api/school/leader/announcements/reach', access: 'leader' },
  { route: 'POST /api/school/leader/announcements', access: 'leader', stepUp: true },
  // «Xabarlar» (U55): ustoz rahbariyatga bildirgan suhbatlar — faqat direktor; javob ota-onaga va ustozga ko'rinadi, ✓.
  { route: 'GET /api/school/leader/escalations', access: 'leader' },
  { route: 'GET /api/school/leader/escalations/:id', access: 'leader' },
  { route: 'POST /api/school/leader/escalations/:id/messages', access: 'leader' },
  { route: 'POST /api/school/leader/escalations/:id/resolve', access: 'leader' },
  // Dars jadvali (2026-12-13): direktor / admin / zavuch — istalgan sinf (butun maktab); qayta tasdiqsiz (tez-tez operativ
  // tahrir). Sinflar ro'yxati, sinf jadvali (ko'rish / haftani saqlash), darsning o'qituvchisi, o'rinbosarlar, maktab fanlari.
  { route: 'GET /api/school/classes', access: 'leader' },
  { route: 'GET /api/school/timetable/classes/:classId', access: 'leader' },
  { route: 'PUT /api/school/timetable/classes/:classId', access: 'leader' },
  { route: 'PATCH /api/school/timetable/lessons/:lessonId/teacher', access: 'leader' },
  { route: 'GET /api/school/timetable/substitutions', access: 'leader' },
  { route: 'POST /api/school/timetable/substitutions', access: 'leader' },
  { route: 'DELETE /api/school/timetable/substitutions/:id', access: 'leader' },
  { route: 'GET /api/school/custom-subjects', access: 'leader' },
];

/**
 * Hech qachon mobilga ochilmaydigan bo'limlar: psixologik testlar, rivojlanish va g'amxo'rlik (bolaning maxfiy
 * ma'lumoti va psixolog ishi faqat panelda — TZ, «Faqat maktab paneli»).
 */
export const MOBILE_FORBIDDEN_PREFIXES = ['/api/school/assessments', '/api/school/development', '/api/school/care'] as const;
