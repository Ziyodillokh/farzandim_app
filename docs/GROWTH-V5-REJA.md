# Parvoz Growth v5 — qurish rejasi

Bu hujjat bola ilovasini (`farzandim_child`, "Parvoz Growth") "tungi shisha" dizaynidagi 73 ekranli konsepsiya v2 asosida qayta qurish rejasi.

- **Dizayn kanvasi:** https://claude.ai/artifact/6dGYYHvENU2LvDbwXRNLm2 — ekranlar va har birining ostidagi izoh.
- **Konsepsiya:** [growth-v5/konsepsiya-v2.md](growth-v5/konsepsiya-v2.md) — 22 qaror, 73 ekran, har tugmaning manzili.
- **Ekran spec'lari:** [growth-v5/spec/](growth-v5/spec/) — `screens.json` va har ekran uchun `<ID>.md`: maqsad, matn, tugmalar, asosiy holat, qo'shimcha holatlar.
- **Kit:** [growth-v5/kit-v5.css](growth-v5/kit-v5.css) va [growth-v5/KIT.md](growth-v5/KIT.md) — Flutter dizayn tizimi shu qiymatlardan ko'chirilgan.

## Asosiy qoidalar

1. **Branch:** `feat/growth-v5`, worktree `farzandim_app-growth-v5`, `feat/iq-apps` ustidan. Push, merge va deploy faqat egasining ruxsati bilan.
2. **Faqat UI qatlami almashadi.** Native qismlar tegilmaydi: Android bloklash va foreground service'lar, iOS Family Controls, joylashuv, qadam, FCM. Mavjud repository va provider'lar qayta ishlatiladi.
3. **Bayroq:** `kGrowthV5` (`--dart-define=GROWTH_V5=true`). O'chiq paytda ilova avvalgidek ishlaydi. 8-bosqichda yoqiladi va eski UI o'chiriladi.
4. **Matn:** o'zbek lotin, `oʻ gʻ` uchun U+02BB, tutuq uchun U+02BC. Kalitlar `g5.*` nomlar maydonida, uch tilda (uz/ru/en) bir xil kalitlar; test buni tekshiradi.
5. **Pastki menyu faqat 4 ta ildiz ekranda:** B01 `/bugun`, U01 `/oqish`, M01 `/maktab`, I01 `/men`. Qolgan ekranlar root navigator'da to'liq ekran sifatida ochiladi.
6. **Har ekran:** spec'dagi barcha tugmalar o'z manziliga olib boradi, ortiqcha tugma yo'q. Har bir holat — yuklanmoqda, bo'sh, xato, oflayn — ko'rsatiladi. 320px kenglik va 1.3 shrift masshtabida toshib ketmaydi. Ekran o'quvchi nomlari bor, bosiladigan zona kamida 48px.
7. **Tekshiruv:** `flutter analyze`, widget testlar (`test/growth/`) va skrinshot (`tool/screenshots/v5_shots.dart`) kanvas bilan solishtiriladi.

## Dizayn tizimi (`lib/design/`)

| Fayl | Nima |
|---|---|
| `tokens.dart` | ranglar, `GHue` (8 rang), fon mavzulari, bo'shliq, radius, gradient va soyalar |
| `typography.dart` | `GText`: Unbounded (sarlavha, raqam) + Onest (matn), raqamlar bir xil enli |
| `icons/g_icon.dart` | `GIcon` — Phosphor Duotone, ikki qatlam. Glyflar `g_icons.g.dart`da, `tool/icons/gen_icons.py` generatsiya qiladi; nomlar ro'yxati `tool/icons/icons.txt` |
| `widgets/g_glass.dart` | `GGlass` (oddiy va `feat`), gradient halqa |
| `widgets/g_buttons.dart` | `GButton` (primary/ghost/sos × lg/md/second), `GIconButton`, `GLink` |
| `widgets/g_bits.dart` | `GTile`, `GChip`, `GNote`, `GProgressBar`, `GSegments`, `GAvatar`, `GBubble` |
| `widgets/g_fields.dart` | `GTextField` (parolni ko'rsatish bilan), `GCodeField` (6 xonali kod) |
| `widgets/g_choice.dart` | `GSegmented`, `GSwitch`, `GOption`, `GStepper`, `GSteps` |
| `widgets/g_layout.dart` | `GBackground`, `GScreen`, `GDock`, `GTopBar`, `GSection`, `GList`, `GListItem` |
| `widgets/g_nav.dart` | `GTabBar`, `GTabInset`, `showGSheet` |

**Unumdorlik qarori:** kartalarda backdrop blur ishlatilmaydi. Fon yumshoq orblardan iborat, shuning uchun yarim shaffof fill bir xil ko'rinadi. Blur faqat suzuvchi menyuda qoladi.

**Ikonlar:** `phosphor_flutter` 2.1.0 Flutter 3.27+ bilan ishlamaydi, chunki `IconData` endi `final class`. Shuning uchun glyflar shriftdan path sifatida olinadi. Yangi ikon kerak bo'lsa: nomni `icons.txt`ga qo'shing va `python3 tool/icons/gen_icons.py`ni ishga tushiring.

## Bosqichlar

| # | Bosqich | Ekranlar | Backend | Holat |
|---|---|---|---|---|
| 0 | Poydevor: dizayn tizimi, 4 tabli karkas, bayroq, galereya, testlar, skrinshot vositasi | — | — | ✅ |
| 1 | Bugun + O'qish | B01–B03, U01–U09, U11–U14, U20 | `/learning`, `/content`, bildirishnomalar; **mavzular katalogi** (backend + admin) deploy qilindi | ✅ (TTS «Tingla» va video subtitr/matn — ma'lumot yo'q, tugmasi yo'q) |
| 2 | Maktab | M01–M08 | yangi: bolaga e'lonlar, dars jadvali, uy vazifasini rasm bilan yuborish va o'qituvchi qabuli | ✅ ilova (`cdfd9941`); backend va panel prod'da (`5bf570ee`). M04: kiosk QR tizimi saqlandi (bolaning statik QR kartasi yo'q) |
| 3 | Bola ovozi | H01–H10 | yangi: haqiqiy anonim oylik so'rov (`studentId`siz) va psixolog bilan chat; xavfsizlik tekshiruvi | ✅ ilova (`b35dd98e`); backend (`b03550c1`) va panel (`512b8357`) prod'da. Ochiq so'rov natijalari yopilguncha hech kimga ko'rinmaydi; javob shkalasi 1–5 |
| 4 | Men + DON | I01–I09 | DON qoidalari jadvali, kutilayotgan/tasdiqlangan DON, nishonlar katalogi, kunlik chegara; ota-onaning `POST xp-events` API'si yopiladi; bildirishnoma matnini yashirish; rozilik yozuvlari | ilova ✅ (`694c6e25`); backend (`3c4df380`) va panel (`8a511d50`) prod'da. DON qoidalari, kutilayotgan DON, kunlik chegara va ota-ona `xp-events` — egasi qarorini kutmoqda; «Matnni yashirish» standarti hozircha o'chiq (eski ilova buzilmasin) |
| 5 | Kirish | A01–A12 | bolaning o'z login-paroli va qurilma kaliti, 6 xonali o'quvchi kodi (o'quvchi va ota-ona alohida slot), bir qurilmada bir nechta akkaunt, tiklash, sessiyani yopish; maktab paneli va ota-ona ilovasiga ta'sir qiladi | |
| 6 | Kelajak + Oila | K01–K06, F01–F05 | haftalik maqsad, xavfsizlik darslari; tasdiqlangan oila a'zolari; SOS tasdig'i bor. Video qo'ng'iroq (F05) — alohida katta ish | |
| 7 | Olimpiada, oflayn, tafakkur | U10, U15–U20 | imzolangan haftalik oflayn to'plam va urinishlarni yuklash, olimpiadaga ro'yxatdan o'tish va natija sanasi, tafakkur mashqlari | |
| 8 | Reliz | — | bayroq yoqiladi, eski UI o'chiriladi, ru/en tarjima, skrinshot QA, xavfsizlik tekshiruvi; merge va deploy egasining ruxsati bilan | |

Har bosqich boshida spec'dagi har bir ekran uchun quyidagilar yoziladi: marshrut, ishlatiladigan provider va endpoint, holatlar ro'yxati. Bosqich oxirida analyze, testlar va skrinshotlar tekshiriladi.

## 1-bosqich: ekran → ma'lumot

| Ekran | Marshrut | Ma'lumot (mavjud) | Yetishmaydi |
|---|---|---|---|
| B01 Bugun | `/bugun` | `learningProfileProvider`, `dailyPlanProvider`, `learningStreakProvider`; DON va daraja `/children/:id/profile`; maktab `/child/school/today`; kunning savoli `/kelajak/overview` | — |
| B02 Bildirishnomalar | `/bugun/xabarlar` | `/children/:id/notifications` | tur bo'yicha ajratish (uy vazifasi / e'lon / oila / neytral xizmat xabari) — server `type` maydoni tekshiriladi |
| B03 Bugun (1–4) | `/bugun` (sinf ≤ 4) | B01 bilan bir xil | «Tingla» — qurilmaning TTS'i |
| U01 O'qish | `/oqish` | profil fanlari, oxirgi tugallanmagan urinish | — |
| U02 Bilim xaritasi | `/oqish/fan/:subject` | — | **mavzular katalogi va mavzu bo'yicha o'zlashtirish** (pastga qarang) |
| U03 Mavzu | `/oqish/mavzu/:topic` | — | mavzu bo'yicha urinish |
| U04/U05 Savol | `/mashq/:attemptId` | `/learning/attempts`, `…/answers` | maslahat (hint) maydoni; «Tinglash» — TTS |
| U06 Tushuntirish | (U04 ichida) | `answers` javobidagi `explanation` | ishlangan misol (hozir matn) |
| U07 To'xtatish | varaq | lokal holat | — |
| U08 Natija | `/mashq/:attemptId/natija` | `…/complete` (+DON), oldingi natija `/learning/results` | kutilayotgan/tasdiqlangan DON (4-bosqich) |
| U09 Urinishlar | `/oqish/urinishlar` | `/learning/results` | olimpiada va baholash guruhlari (7-bosqich) |
| U11–U14 Kutubxona | `/oqish/kutubxona/...` | `/content/*`, audio_service, video pleyerlar | ijro joyi va bob progressi serverda yo'q; subtitr va transkript yo'q |

**Hali qurilmagan ekranlarga havolalar** (F03 SOS, I06 Daraja, M01 Maktab, K02 Kunning savoli) o'z bosqichigacha mavjud eski ekranlarga olib boradi. Hech bir tugma bo'sh qolmaydi.

**Mavzular muammosi.** Savollar bankida 330 savol bor, mavzular esa erkin matn: masalan matematikada 45 savol 38 mavzuga bo'lingan. U02 (mavzular yo'li) va U03 (bitta mavzu bo'yicha 10 savol) uchun quyidagilar kerak:
- mavzular katalogi: fan, sinf, tartib va nom;
- savolning mavzuga bog'lanishi;
- har mavzuda kamida 10–20 savol;
- o'zlashtirish qoidasi: oxirgi javoblar bo'yicha «O'zlashtirilgan» / «Mashq kerak» / «Hali baholanmagan».

Taklif: backend va admin panelga mavzular katalogi qo'shiladi, savollarni kontent jamoasi yuklaydi. Mavzuda savol yetarli bo'lmaguncha ilova fan bo'yicha aralash kunlik mashqni ko'rsatadi (hozirgi xatti-harakat).

## Ochiq qarorlar (egasi)

- **DON qoidalari** (4-bosqich). Taklif:
  - miqdorni faqat Parvoz jadvali belgilaydi; oʻqituvchi va ota-ona belgilamaydi;
  - test uchun javob berilgan har savol 1 DON, tugatgani uchun +3, oʻz natijasidan yaxshilasa +3;
  - yozma vazifa — 8 DON, oʻqituvchi qabul qilgach;
  - kitob va video — har 2 daqiqaga 1 DON, bitta material uchun eng koʻpi 15;
  - bonuslar: uchala fan bajarilsa +10, haftalik maqsad +20, 7 kunlik seriya +15;
  - kuniga eng koʻpi 60 DON;
  - sezgir soʻrovlar, murojaatlar, xavfsizlik darslari va IQ uchun 0.

  Holat: **tasdiq kutilmoqda.** Qadam uchun DON qolishi ham hal qilinmagan.
- **Jins (A06) majburiymi?** Hozir majburiy emas va oldindan tanlanmagan.
- **F05 video qo'ng'iroq** — hajmi va qaysi bosqichda qilinishi.
