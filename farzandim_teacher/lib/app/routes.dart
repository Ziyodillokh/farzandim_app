// Yo'nalish manzillari — sahifalar va router bir-birini import qilmasin (aylanma bog'liqlik yo'q).

abstract final class AppRoutes {
  /// Ilovaga kirish: vakolatga qarab o'qituvchi «Bugun» iga yoki rahbar «Maktab» iga yo'naltiriladi
  /// (`features/leader/shell/shell_mode.dart`); vakolat hali noma'lum bo'lsa — shu yerda kutish ekrani.
  static const home = '/';

  /// O'qituvchi qobig'i: «Bugun» (E06).
  static const today = '/today';
  static const messages = '/messages';
  static const homework = '/homework';
  static const classes = '/classes';
  static const notifications = '/notifications';
  static const connect = '/connect';
  static const login = '/login';
  static const profile = '/profile';
  static const blocked = '/blocked';
  static const update = '/update';

  /// Rahbar qobig'i (dizayn 4-qism): Maktab · Davomat · Xabarlar · Boshqaruv.
  static const leader = '/leader';
  static const leaderAttendance = '$leader/attendance';
  static const leaderMessages = '$leader/messages';
  static const leaderManage = '$leader/manage';

  /// «Boshqaruv» bo'limlari (D10), menyu ustida to'liq ekran: favqulodda rejim (D11) va xodimlar (D12–D14).
  static const leaderEmergency = '$leaderManage/emergency';
  static const leaderStaff = '$leaderManage/staff';
  static const leaderNewStaff = '$leaderStaff/new';
  static String leaderStaffMember(String staffId) => '$leaderStaff/${Uri.encodeComponent(staffId)}';

  /// O'quvchi qidiruvi («Boshqaruv» → O'quvchilar, «Maktab» → Qidirish) va topilgan o'quvchi kartasi (D15). «Karta» tez
  /// amali — o'sha qidiruv, kartani bloklash izohi bilan.
  static const leaderStudents = '$leaderManage/students';
  static const leaderCardSearch = '$leaderStudents?for=card';
  static String leaderFoundStudent(String studentId) => '$leaderStudents/${Uri.encodeComponent(studentId)}';

  /// Rahbar: sinf ichida kim yo'q (D05) — `/leader/attendance/:classId`, menyu ustida to'liq ekran.
  static String leaderClass(String classId) => '$leaderAttendance/${Uri.encodeComponent(classId)}';

  /// Sinf o'quvchilari (D05 → «O'quvchilar») va o'quvchi kartasi (D15) — sinf ichidan:
  /// `/leader/attendance/:classId/students[/:studentId]`.
  static String leaderClassStudents(String classId) => '${leaderClass(classId)}/students';
  static String leaderStudent(String classId, String studentId) =>
      '${leaderClassStudents(classId)}/${Uri.encodeComponent(studentId)}';

  /// Rahbar «Xabarlar»i (D06–D09), menyu ustida to'liq ekran: ustoz bildirgan suhbat (D07), rahbarga to'g'ridan-to'g'ri
  /// yozilgan suhbat (ustozning suhbat ekrani) va yangi e'lon (D08, D09).
  static String leaderEscalation(String threadId) => '$leaderMessages/escalations/${Uri.encodeComponent(threadId)}';
  static String leaderThread(String threadId) => '$leaderMessages/direct/${Uri.encodeComponent(threadId)}';
  static const leaderAnnounce = '$leaderMessages/announce';

  /// Rahbar «Boshqaruv»i ichi, menyu ustida to'liq ekran: to'lovlar (D16), hisobotlar (D17) va audit jurnali (D18).
  static const leaderPayments = '$leaderManage/payments';
  static const leaderReports = '$leaderManage/reports';
  static const leaderAudit = '$leaderManage/audit';

  /// «Boshqaruv»: School Mode istisnolari («Istisnolar · N», bekor qilish) va faol eslatmalar (faqat ko'rish).
  static const leaderExceptions = '$leaderManage/exceptions';
  static const leaderReminders = '$leaderManage/reminders';

  /// «Boshqaruv» → «Dars jadvali» (`timetable.manage`): sinf tanlovi va sinfning haftalik jadvali / o'rinbosarlari.
  /// `name` — sarlavha uchun sinf nomi (jadval yuklanguncha ham ko'rinsin).
  static const leaderTimetable = '$leaderManage/timetable';
  static String leaderTimetableClass(String classId, {String? name}) => Uri(
    path: '$leaderTimetable/${Uri.encodeComponent(classId)}',
    queryParameters: name == null || name.isEmpty ? null : {'name': name},
  ).toString();

  /// O'qituvchining haftalik jadvali — «Bugun» ustida.
  static const myWeek = '$today/week';

  /// Tablar ichidan ochiladigan sahifalar (tab menyusi ustida, to'liq ekran).
  static String thread(String id) => '$messages/thread/${Uri.encodeComponent(id)}';
  static const newHomework = '$homework/new';

  /// «Dars varag'i» dan (E07): sinf va jadvaldagi fan matni oldindan beriladi.
  static String newHomeworkFor({required String classId, required String lessonSubject}) =>
      Uri(path: newHomework, queryParameters: {'class': classId, 'subject': lessonSubject}).toString();
  static String submissions(String assignmentId) => '$homework/${Uri.encodeComponent(assignmentId)}';
  static String review(String assignmentId, {String? studentId}) => Uri(
    path: '${submissions(assignmentId)}/review',
    queryParameters: studentId == null ? null : {'student': studentId},
  ).toString();

  /// Erta ketish so'rovlari (E20): `/classes/early-exits` — routerda `:classId` dan oldin (sinf id'si deb olinmaydi).
  static const earlyExits = '$classes/early-exits';

  /// Bitta so'rov (push bosilganda): ro'yxat va shu so'rov varag'i ochiq.
  static String earlyExit(String id) => '$earlyExits/${Uri.encodeComponent(id)}';

  /// «Sababli» arizalar (E24): `/classes/absence-notices`.
  static const absenceNotices = '$classes/absence-notices';

  /// Bitta ariza: `/classes/absence-notices/:noticeId` (orqaga — ro'yxatga).
  static String absenceNotice(String id) => '$absenceNotices/${Uri.encodeComponent(id)}';

  /// Davomat ziddiyatlari (E23·c): `/classes/conflicts` — routerda `:classId` dan oldin.
  static const conflicts = '$classes/conflicts';

  /// Bitta ziddiyat (push bosilganda): ro'yxat va shu ziddiyat varag'i ochiq.
  static String conflict(String id) => '$conflicts/${Uri.encodeComponent(id)}';

  /// Sinf varag'i (E17): `/classes/:classId`.
  static String classPage(String classId) => '$classes/${Uri.encodeComponent(classId)}';

  /// Sinfning bugungi davomati (E18): `/classes/:classId/attendance`.
  static String classAttendance(String classId) => '${classPage(classId)}/attendance';

  /// 1-dars yo'qlamasi (E23): `/classes/:classId/rollcall` — push bosilganda ham shu yerga ochiladi.
  static String rollCall(String classId) => '${classPage(classId)}/rollcall';
}
