// Route nomlari konstantalari — path string'lar faqat shu yerda yoziladi,
// tipo'lar va rename muammolarining oldini oladi.

/// Ilovadagi barcha route'lar.
class AppRoutes {
  AppRoutes._();

  /// Bosh sahifa — Welcome ekran (auth qilmaganlar uchun); kirgan
  /// foydalanuvchi router redirect bilan dashboard'ga yo'naltiriladi.
  static const String welcome = '/';

  /// Birinchi ochilish — til tanlash ekrani (3 til). Til tanlanmaguncha
  /// boshqa sahifaga o'tib bo'lmaydi; tanlangach saqlanadi va qayta chiqmaydi.
  static const String languageSelect = '/language';

  /// Telegram Login WebView — backend bilan auth
  /// (Firebase phone OTP o'rnini bosgan).
  static const String telegramLogin = '/login-telegram';

  /// Akkauntga kirish — email/telefon + parol.
  static const String signIn = '/sign-in';

  /// Ro'yxatdan o'tish — telefon/email tab + parol.
  static const String signUp = '/sign-up';

  /// Parolni tiklash (hozircha UI stub — backend keyin ulanadi).
  static const String forgotPassword = '/forgot-password';

  /// Akkauntga qo'shilish — boshqa qurilmaga QR orqali ulanish.
  static const String addAccount = '/add-account';

  /// Kirgandan keyingi yo'naltiruvchi: oila holatiga qarab «Qanday
  /// boshlaymiz?», Maktab yoki Nazorat tabi.
  static const String home = '/home';

  /// «Qanday boshlaymiz?» — farzand va maktab hali yo'q yangi ota-ona.
  static const String start = '/start';

  /// Nazorat tabi — farzandlar telefoni (joylashuv, ekran vaqti, ...).
  /// Eski nom saqlangan: ko'p ekran va push shu manzilga qaytadi.
  static const String dashboard = '/dashboard';

  /// Profil tabi — akkaunt, farzandlar, obuna va sozlamalar.
  static const String profile = '/profile';

  /// Yangi bola qo'shish formi.
  static const String addChild = '/add-child';

  /// Oila kodi ekrani — bola qo'shilgandan keyin ochiladi.
  /// Navigatsiya uchun [familyCodePath]'dan foydalaning.
  static const String familyCodePattern = '/family-code/:childId';

  static String familyCodePath(String childId) => '/family-code/$childId';

  /// Nazorat o'rnatish ekrani — bola qo'shilgandan keyin (oila kodidan oldin).
  /// Navigatsiya uchun [controlsSetupPath]'dan foydalaning.
  static const String controlsSetupPattern = '/controls-setup/:childId';

  static String controlsSetupPath(String childId) => '/controls-setup/$childId';

  /// Bola sozlamalari (nazorat hub) — dashboard "Bola sozlamalari" kartasi.
  static const String childSettingsPattern = '/child-settings/:childId';

  static String childSettingsPath(String childId) => '/child-settings/$childId';

  /// Bolaning kirish ma'lumotlari: login va parol berish/yangilash va
  /// bolaning "parolni unutdim" so'rovlari (push `CHILD_RECOVERY_REQUEST`).
  static const String childCredentialsPattern = '/child-credentials/:childId';

  static String childCredentialsPath(String childId) =>
      '/child-credentials/$childId';

  // Jonli eshitish — ota-ona bola atrofini JONLI eshitadi (extra: bola ismi).
  static const String listenPattern = '/listen/:childId';
  static String listenPath(String childId) => '/listen/$childId';

  /// Manzillar (geo-zonalar) o'rnatish — wizard 3-qadam (nazoratdan keyin).
  /// Navigatsiya uchun [addressesSetupPath]'dan foydalaning.
  static const String addressesSetupPattern = '/addresses-setup/:childId';

  static String addressesSetupPath(String childId) =>
      '/addresses-setup/$childId';

  /// Bildirishnomalar ekrani.
  static const String notifications = '/notifications';

  /// Bitta bildirishnoma detal sahifasi (route `extra` = AppNotification).
  static const String notificationDetail = '/notification-detail';

  /// Sozlamalar ekrani (asosiy menyu).
  static const String settings = '/settings';

  /// Parvoz Premium (obuna / paywall) sahifasi.
  static const String premium = '/premium';

  /// Ilova haqida.
  static const String settingsAbout = '/settings/about';

  /// Faol sessiyalar — login qilingan qurilmalar.
  static const String settingsSessions = '/settings/sessions';

  /// 3-qurilma kirish so'rovi (limit) — route `extra` = pendingToken.
  static const String sessionAccessRequest = '/session-access-request';

  /// Kirish so'rovini tasdiqlash/rad etish (ulangan qurilma ko'radi).
  static const String sessionAccessApprove = '/session-access-approve';

  /// Bolalarni boshqarish ro'yxati.
  static const String settingsChildren = '/settings/children';

  /// Eslatma sozlamalari (dars/sport/kontent + tinch soat) — bola bo'yicha.
  static const String notificationPreferencesPattern =
      '/notification-preferences/:childId';
  static String notificationPreferencesPath(String childId) =>
      '/notification-preferences/$childId';

  /// Hisobni butunlay o'chirish (Play Market talabi).
  static const String settingsDeleteAccount = '/settings/delete-account';

  /// Maxfiylik siyosati (Play Market / COPPA / ZRU-547 talabi).
  static const String legalPrivacyPolicy = '/legal/privacy-policy';

  /// Foydalanish shartlari.
  static const String legalTermsOfService = '/legal/terms-of-service';

  /// Bola ma'lumotlarini tahrirlash.
  static const String editChildPattern = '/edit-child/:id';

  static String editChildPath(String id) => '/edit-child/$id';

  /// Bola joylashuvini xaritada ko'rsatish.
  static const String locationPattern = '/location/:childId';

  static String locationPath(String childId) => '/location/$childId';

  /// Bola DON tarixi — donlar qayerdan yig'ilgani (reyting'dan ochiladi).
  static const String donHistoryPattern = '/don-history/:childId';

  static String donHistoryPath(String childId) => '/don-history/$childId';

  /// Bola harakat tarixi — Polyline xaritada.
  static const String locationHistoryPattern = '/location/:childId/history';

  static String locationHistoryPath(String childId) =>
      '/location/$childId/history';

  /// Bola uchun geo-zonalar ro'yxati (per-child).
  static const String geoZonesPattern = '/geo-zones/:childId';

  static String geoZonesPath(String childId) => '/geo-zones/$childId';

  /// Bola uchun yangi geo-zona qo'shish formi.
  static const String geoZonesAddPattern = '/geo-zones/:childId/add';

  static String geoZonesAddPath(String childId) => '/geo-zones/$childId/add';

  /// Geo-zonani tahrirlash (`:id` — tahrirlanadigan zona).
  static const String geoZonesEditPattern = '/geo-zones/:childId/edit/:id';

  static String geoZonesEditPath(String childId, String id) =>
      '/geo-zones/$childId/edit/$id';

  // ─── Quick Actions (Bosqich 5) ──────────────────────────────────

  /// Qurilma sozlamalari.
  static const String qaDevicePattern = '/quick-actions/device/:childId';

  /// Berilgan bola id'si uchun qurilma sozlamalari path.
  static String qaDevicePath(String childId) =>
      '/quick-actions/device/$childId';

  /// Bola qurilmasidagi ilova ruxsatlari (Device Settings ichidan).
  static const String appPermissionsPattern =
      '/quick-actions/permissions/:childId';

  /// Berilgan bola id'si uchun ilova ruxsatlari path.
  static String appPermissionsPath(String childId) =>
      '/quick-actions/permissions/$childId';

  /// Bitta ruxsat uchun ilovalar ro'yxati ("Kamera uchun ruxsatlar").
  static const String permissionAppsPattern =
      '/quick-actions/permissions/:childId/:permission';

  /// Berilgan bola + ruxsat uchun ilovalar ro'yxati path.
  static String permissionAppsPath(String childId, String permission) =>
      '/quick-actions/permissions/$childId/$permission';

  /// Bola bilan ovozli xabar chati (Telegram-style, per child).
  ///
  /// Dashboard'dagi bola karta'sidagi "Ovoz xabarlari" tugmasi shu
  /// route'ga olib boradi — to'g'ridan-to'g'ri o'sha bola chatiga.
  static const String qaVoicePattern = '/quick-actions/voice/:childId';

  /// Berilgan bola id'si uchun chat path.
  static String qaVoicePath(String childId) => '/quick-actions/voice/$childId';

  /// Barcha bolalar bilan ovozli xabarlar list ekrani (global,
  /// childId yo'q). Telegram chat list uslubida — har bola
  /// preview + unread badge.
  static const String voiceMessages = '/voice-messages';

  /// "Chatlar" — preview chat ro'yxati (Parvoz dizayn, mock).
  static const String chatList = '/chats';

  /// Preview chat detali (`:id` — kontakt id'si).
  static const String chatDetailPattern = '/chats/:id';

  static String chatDetailPath(String id) => '/chats/$id';

  /// Bola ilovalari foydalanish statistikasi (App Restrictions feature).
  /// `:childId` — qaysi bolaning statistikasi (per-child).
  static const String appRestrictionsPattern = '/app-restrictions/:childId';

  /// Berilgan bola id'si uchun App Restrictions path.
  static String appRestrictionsPath(String childId) =>
      '/app-restrictions/$childId';

  /// "Qurilma cheklovlari" — ilova limitlari ekrani (Figma 1:1).
  /// `:childId` — qaysi bolaning cheklovlari.
  static const String appLimitsPattern = '/app-limits/:childId';

  /// Berilgan bola id'si uchun App Limits path.
  static String appLimitsPath(String childId) => '/app-limits/$childId';

  /// "Nazorat siyosati" hub (4 nazorat kartasi). Ekran vaqti sahifasidan.
  static const String controlPolicyPattern = '/control-policy/:childId';

  /// Berilgan bola id'si uchun Nazorat siyosati path.
  static String controlPolicyPath(String childId) => '/control-policy/$childId';

  /// Bola jadvali (Schedules feature — Firestore CRUD).
  /// `:childId` — qaysi bolaning jadvallari (per-child).
  static const String schedulesPattern = '/schedules/:childId';

  /// Berilgan bola id'si uchun jadvallar list path.
  static String schedulesPath(String childId) => '/schedules/$childId';

  /// Haftalik hisobot (qadam + ekran vaqti + ilovalar).
  static const String weeklyReportPattern = '/weekly-report/:childId';

  /// Berilgan bola id'si uchun haftalik hisobot path.
  static String weeklyReportPath(String childId) => '/weekly-report/$childId';

  /// Bola yutuqlari (Gamification — Sprint 4.4.6).
  static const String childAchievementsPattern = '/achievements/:childId';
  static String childAchievementsPath(String childId) =>
      '/achievements/$childId';

  /// Qadam batafsil (kunlik/haftalik qadam) — dashboard qadam kartasidan.
  static const String stepsDetailPattern = '/steps/:childId';
  static String stepsDetailPath(String childId) => '/steps/$childId';

  static const String streakDetailPattern = '/streak/:childId';
  static String streakDetailPath(String childId) => '/streak/$childId';

  /// SOS alerts list (Sprint 4.4.15).
  static const String sosAlerts = '/sos-alerts';

  /// Photo requests list per child (Sprint 4.4.16).
  static const String photoRequestsPattern = '/photo-requests/:childId';
  static String photoRequestsPath(String childId) => '/photo-requests/$childId';

  /// Feedback inbox per child (Sprint 4.4.17).
  static const String feedbackInboxPattern = '/feedback/:childId';
  static String feedbackInboxPath(String childId) => '/feedback/$childId';

  // Sprint 4.4.34: alohida /video-chat ekran olib tashlandi.
  // Video xabarlar voice chat ichida Telegram-style yumaloq bubble.

  /// Pair requests per child (Sprint 4.4.25).
  static const String pairRequestsPattern = '/pair-requests/:childId';
  static String pairRequestsPath(String childId) => '/pair-requests/$childId';

  // ─── Parvoz School (maktab), Growth va Kelajak ──────────────────

  /// Maktab bosh sahifasi — maktablar, o'quvchilar va bo'limlar.
  static const String school = '/school';

  /// School Mode eslatmasi (push `SCHOOL_MODE_REMIND`): maktab sahifasi
  /// o'quvchi uchun kerakli qadamni (moslash / ulash / ruxsat) ochadi.
  static String schoolRemindPath(String studentId) =>
      _withQuery(school, {'remind': studentId});

  /// Maktab taklif kodini kiritish (yoki QR skanerlash).
  static const String schoolLink = '/school/link';

  /// Kod oldindan to'ldirilgan ulanish sahifasi (deep link'dan).
  static String schoolLinkPath({String? code}) => code == null
      ? schoolLink
      : Uri(path: schoolLink, queryParameters: {'code': code}).toString();

  /// Taklif havolasi (`https://farzandimedu.uz/link?code=…`) — deep link.
  /// Sahifa yo'q: router kodni eslab qoladi va maktabga ulanishga olib boradi.
  static const String inviteLink = '/link';

  /// Maktab e'lonlari.
  static const String schoolAnnouncements = '/school/announcements';

  /// E'lonlar, push'dagi e'lon ochilgan holda ([focus] — `announcementId`).
  /// Push matni URL'ga YOZILMAYDI (tashqi havola bilan soxta "e'lon"
  /// ko'rsatib bo'lmasin) — u `GoRouter` `extra`sida keladi
  /// (`SchoolAnnouncementPreview`).
  static String schoolAnnouncementsPath({String? focus}) =>
      _withQuery(schoolAnnouncements, {'focus': ?focus});

  /// To'lov eslatmalari va "to'laganman" so'rovlari.
  static const String schoolPayments = '/school/payments';

  /// To'lovlar, [verification] so'rovi ajratilgan holda (push
  /// `SCHOOL_VERIFICATION_ANSWERED`).
  static String schoolPaymentsPath({String? verification}) =>
      _withQuery(schoolPayments, {'verification': ?verification});

  /// Erta ketish so'rovlari.
  static const String schoolEarlyExits = '/school/early-exits';

  /// O'quvchining oylik davomati (`?month=YYYY-MM` ixtiyoriy — berilmasa
  /// joriy oy). Navigatsiya uchun [schoolAttendancePath].
  static const String schoolAttendancePattern = '/school/attendance/:studentId';

  static String schoolAttendancePath(String studentId, {String? month}) {
    final path = '/school/attendance/$studentId';
    return month == null
        ? path
        : '$path?month=${Uri.encodeQueryComponent(month)}';
  }

  /// Bitta e'lon (ro'yxatdan `extra` bilan; push / havola — id bo'yicha).
  static const String schoolAnnouncementPattern =
      '/school/announcements/:announcementId';

  static String schoolAnnouncementPath(String announcementId) =>
      '/school/announcements/${Uri.encodeComponent(announcementId)}';

  /// Maktab bilan bog'lanish: kontaktlar va murojaatlarim (`student` —
  /// tanlangan o'quvchi; berilmasa birinchisi).
  static const String schoolContacts = '/school/contacts';

  static String schoolContactsPath({String? student}) =>
      _withQuery(schoolContacts, {'student': ?student});

  /// Xodim sahifasi — unga mos xabar shablonlari (`student` majburiy).
  static const String schoolContactPattern = '/school/contacts/:staffId';

  static String schoolContactPath(String staffId, {required String student}) =>
      _withQuery('/school/contacts/${Uri.encodeComponent(staffId)}', {
        'student': student,
      });

  /// Xodim bilan yozishma (push `SCHOOL_PARENT_MESSAGE`).
  static const String schoolThreadPattern = '/school/threads/:threadId';

  static String schoolThreadPath(String threadId) =>
      '/school/threads/${Uri.encodeComponent(threadId)}';

  /// "Farzandim maktabda" — o'quvchi statistikasi.
  static const String schoolStudentPattern = '/school/students/:studentId';

  static String schoolStudentPath(String studentId) =>
      '/school/students/${Uri.encodeComponent(studentId)}';

  /// Bolaning Growth (kunlik testlar) natijalari.
  static const String growthPattern = '/growth/:childId';

  static String growthPath(String childId) => '/growth/$childId';

  /// Bolaning Kelajak xulosasi (qiziqishlar, kuchli tomonlar, Career Lab).
  static const String kelajakPattern = '/kelajak/:childId';

  static String kelajakPath(String childId) => '/kelajak/$childId';

  /// Bo'sh qiymatlarsiz so'rov qatori; hech narsa qolmasa — yo'lning o'zi.
  static String _withQuery(String path, Map<String, String> query) {
    final params = {
      for (final entry in query.entries)
        if (entry.value.trim().isNotEmpty) entry.key: entry.value,
    };
    if (params.isEmpty) return path;
    return Uri(path: path, queryParameters: params).toString();
  }
}
