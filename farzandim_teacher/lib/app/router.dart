// Yo'nalishlar: darvoza holati (ulanganmi, to'siq, yangilash) yagona `redirect` da hal qilinadi, so'ng qobiq tanlovi
// (`shellRedirect`). Ichkarida — o'qituvchi qobig'i yoki rahbar qobig'i (har biri 4 tab, har tab o'z navigatsiya steki
// bilan); `/` — kirish nuqtasi (vakolat noma'lum bo'lsa kutish ekrani); profil va bildirishnomalar tablar ustidan.

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/absence_notice_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/absence_notices_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_attendance_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/classes_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/conflicts_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/early_exits_page.dart';
import 'package:farzandim_teacher/features/connect/connect_page.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/homework/presentation/homework_page.dart';
import 'package:farzandim_teacher/features/homework/presentation/new_homework_page.dart';
import 'package:farzandim_teacher/features/homework/presentation/review_page.dart';
import 'package:farzandim_teacher/features/homework/presentation/submissions_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/announce_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/attendance_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/audit_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/class_detail_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/escalation_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_messages_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/class_students_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/emergency_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/exceptions_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/leader_student_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/manage_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/new_staff_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/reminders_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_detail_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/student_search_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/payments_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/reports_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/school_page.dart';
import 'package:farzandim_teacher/features/leader/shell/leader_shell.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_mode.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_start_page.dart';
import 'package:farzandim_teacher/features/login/presentation/login_page.dart';
import 'package:farzandim_teacher/features/messages/presentation/messages_page.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_page.dart';
import 'package:farzandim_teacher/features/notifications/presentation/notifications_page.dart';
import 'package:farzandim_teacher/features/profile/presentation/profile_page.dart';
import 'package:farzandim_teacher/features/shell/staff_shell.dart';
import 'package:farzandim_teacher/features/status/status_page.dart';
import 'package:farzandim_teacher/features/timetable/presentation/class_timetable_page.dart';
import 'package:farzandim_teacher/features/timetable/presentation/my_week_page.dart';
import 'package:farzandim_teacher/features/timetable/presentation/timetable_classes_page.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Ulanmagan xodim ko'ra oladigan sahifalar.
const Set<String> _signedOutRoutes = {AppRoutes.connect, AppRoutes.login};

/// Ulangan xodimni ichkariga qaytaradigan sahifalar.
const Set<String> _gateRoutes = {AppRoutes.connect, AppRoutes.login, AppRoutes.blocked, AppRoutes.update};

/// Ulanish kodi shakli (backend `normalizeActivationCode`: 10 belgi, chiziqcha bilan yoki chiziqchasiz). Boshqa narsa
/// havoladan maydonga qo'yilmaydi — oddiy ulanish ekrani ochiladi.
final _activationCodeShape = RegExp(r'^[0-9A-Za-z-]{10,16}$');

/// Ustunlik: yangilash > ulanmagan > to'siq > ichkari. `null` — o'z joyida qoladi. QR havolasi
/// (`parvozustoz://activate?code=…`, TZ U01) ilovani ochganda kod ulanish ekraniga uzatiladi — xodim «Ulanish» ni o'zi
/// bosadi (begona havola telefonni boshqa hisobga jimgina ulamasin).
String? gateRedirect(AppGate gate, Uri uri) {
  final location = uri.path.isEmpty ? AppRoutes.home : uri.path;
  if (gate.update != null) return location == AppRoutes.update ? null : AppRoutes.update;
  if (!gate.signedIn) {
    if (_signedOutRoutes.contains(location)) return null;
    final code = uri.queryParameters['code'];
    return code == null || !_activationCodeShape.hasMatch(code)
        ? AppRoutes.connect
        : Uri(path: AppRoutes.connect, queryParameters: {'code': code}).toString();
  }
  if (gate.blockCode != null) return location == AppRoutes.blocked ? null : AppRoutes.blocked;
  return _gateRoutes.contains(location) ? AppRoutes.home : null;
}

final routerProvider = Provider<GoRouter>((ref) {
  final gate = ValueNotifier<AppGate>(ref.read(appGateProvider));
  final shells = ValueNotifier<ShellMode>(ref.read(shellModeProvider));
  ref
    ..listen(appGateProvider, (_, next) => gate.value = next)
    ..listen(shellModeProvider, (_, next) => shells.value = next)
    ..onDispose(gate.dispose)
    ..onDispose(shells.dispose);
  // Tab ichidagi ichki sahifalar (suhbat, uy ishi formasi, tekshirish) shu navigatorda — menyu ustida, to'liq ekran.
  final rootKey = GlobalKey<NavigatorState>(debugLabel: 'root');
  final router = GoRouter(
    navigatorKey: rootKey,
    refreshListenable: Listenable.merge([gate, shells]),
    redirect: (context, state) =>
        gateRedirect(gate.value, state.uri) ??
        (gate.value.signedIn ? shellRedirect(shells.value, state.uri.path) : null),
    routes: [
      GoRoute(path: AppRoutes.home, builder: (context, state) => const ShellStartPage()),
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => StaffShell(navigationShell: shell),
        branches: [
          _branch(
            AppRoutes.today,
            (_) => const HomePage(),
            routes: [
              GoRoute(path: 'week', parentNavigatorKey: rootKey, builder: (context, state) => const MyWeekPage()),
            ],
          ),
          _branch(
            AppRoutes.messages,
            (_) => const MessagesPage(),
            routes: [
              GoRoute(
                path: 'thread/:id',
                parentNavigatorKey: rootKey,
                builder: (context, state) => ThreadPage(threadId: state.pathParameters['id']!),
              ),
            ],
          ),
          _branch(
            AppRoutes.homework,
            (_) => const HomeworkPage(),
            routes: [
              // `new` — `:id` dan oldin (aks holda «new» topshiriq id'si deb olinadi).
              GoRoute(
                path: 'new',
                parentNavigatorKey: rootKey,
                builder: (context, state) => NewHomeworkPage(
                  initialClassId: state.uri.queryParameters['class'],
                  lessonSubject: state.uri.queryParameters['subject'],
                ),
              ),
              GoRoute(
                path: ':id',
                parentNavigatorKey: rootKey,
                builder: (context, state) => SubmissionsPage(assignmentId: state.pathParameters['id']!),
                routes: [
                  GoRoute(
                    path: 'review',
                    parentNavigatorKey: rootKey,
                    builder: (context, state) => ReviewPage(
                      assignmentId: state.pathParameters['id']!,
                      studentId: state.uri.queryParameters['student'],
                    ),
                  ),
                ],
              ),
            ],
          ),
          _branch(
            AppRoutes.classes,
            (_) => const ClassesPage(),
            routes: [
              // Navbatlar (E20, E23·c, E24) — `:classId` dan OLDIN (go_router tartib bilan tanlaydi: aks holda
              // «early-exits» sinf id'si deb olinardi). Menyu ustida, to'liq ekran; sinf varag'idan ustiga ochiladi
              // (orqaga — unga), push / «Bugun» dan — orqaga «Sinflarim» (ariza — ro'yxatga).
              ..._queueRoutes(rootKey),
              // 1-dars yo'qlamasi (E23) — «Sinflarim» ning bevosita bolasi: orqaga — sinflar ro'yxatiga (o'rinbosarning
              // sinfi ro'yxatda bo'lmasligi mumkin). Push bosilganda ham shu yerga; menyu ustida, to'liq ekran.
              GoRoute(
                path: ':classId/rollcall',
                parentNavigatorKey: rootKey,
                builder: (context, state) => RollCallPage(classId: state.pathParameters['classId']!),
              ),
              _classRoute(rootKey),
            ],
          ),
        ],
      ),
      _leaderShell(rootKey),
      GoRoute(path: AppRoutes.notifications, builder: (context, state) => const NotificationsPage()),
      GoRoute(
        path: AppRoutes.connect,
        // Har yangi QR kodi — yangi holat (oldingi kiritilgan matn bilan aralashmasin).
        builder: (context, state) {
          final code = state.uri.queryParameters['code'];
          return ConnectPage(key: ValueKey(code), initialCode: code);
        },
      ),
      GoRoute(path: AppRoutes.login, builder: (context, state) => const LoginPage()),
      GoRoute(path: AppRoutes.profile, builder: (context, state) => const ProfilePage()),
      GoRoute(path: AppRoutes.blocked, builder: (context, state) => const BlockedPage()),
      GoRoute(path: AppRoutes.update, builder: (context, state) => const UpdatePage()),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});

/// Erta ketish (E20: ro'yxat; push — ro'yxat va so'rov varag'i), davomat ziddiyatlari (E23·c: xuddi shunday) va
/// «Sababli» arizalar (E24: ro'yxat → ariza).
List<RouteBase> _queueRoutes(GlobalKey<NavigatorState> rootKey) => [
  GoRoute(
    path: 'early-exits',
    parentNavigatorKey: rootKey,
    builder: (context, state) => const EarlyExitsPage(),
  ),
  GoRoute(
    path: 'early-exits/:exitId',
    parentNavigatorKey: rootKey,
    builder: (context, state) => EarlyExitsPage(openId: state.pathParameters['exitId']),
  ),
  GoRoute(
    path: 'conflicts',
    parentNavigatorKey: rootKey,
    builder: (context, state) => const ConflictsPage(),
  ),
  GoRoute(
    path: 'conflicts/:conflictId',
    parentNavigatorKey: rootKey,
    builder: (context, state) => ConflictsPage(openId: state.pathParameters['conflictId']),
  ),
  GoRoute(
    path: 'absence-notices',
    parentNavigatorKey: rootKey,
    builder: (context, state) => const AbsenceNoticesPage(),
    routes: [
      GoRoute(
        path: ':noticeId',
        parentNavigatorKey: rootKey,
        builder: (context, state) => AbsenceNoticePage(noticeId: state.pathParameters['noticeId']!),
      ),
    ],
  ),
];

/// Rahbar qobig'i (dizayn 4-qism): Maktab · Davomat · Xabarlar · Boshqaruv. Sinf ichida (D05), o'quvchi kartasi (D15),
/// suhbat (D07), yangi e'lon (D08) va «Boshqaruv» ichi (D11–D18) — menyu ustida, to'liq ekran.
StatefulShellRoute _leaderShell(GlobalKey<NavigatorState> rootKey) => StatefulShellRoute.indexedStack(
  builder: (context, state, shell) => LeaderShell(navigationShell: shell),
  branches: [
    _branch(AppRoutes.leader, (_) => const SchoolPage()),
    _branch(
      AppRoutes.leaderAttendance,
      (_) => const LeaderAttendancePage(),
      routes: [
        GoRoute(
          path: ':classId',
          parentNavigatorKey: rootKey,
          builder: (context, state) => LeaderClassPage(classId: state.pathParameters['classId']!),
          routes: [
            // Sinf o'quvchilari va o'quvchi kartasi (D15) — sinf ichidan.
            GoRoute(
              path: 'students',
              parentNavigatorKey: rootKey,
              builder: (context, state) => LeaderClassStudentsPage(classId: state.pathParameters['classId']!),
            ),
            GoRoute(
              path: 'students/:studentId',
              parentNavigatorKey: rootKey,
              builder: (context, state) => LeaderStudentPage(
                classId: state.pathParameters['classId'],
                studentId: state.pathParameters['studentId']!,
              ),
            ),
          ],
        ),
      ],
    ),
    _branch(AppRoutes.leaderMessages, (_) => const LeaderMessagesPage(), routes: _leaderMessageRoutes(rootKey)),
    _branch(AppRoutes.leaderManage, (_) => const ManagePage(), routes: _leaderManageRoutes(rootKey)),
  ],
);

/// «Boshqaruv» ichi (menyu ustida, to'liq ekran): favqulodda (D11), xodimlar (D12–D14), o'quvchi qidiruvi va kartasi
/// (D15), to'lovlar (D16), hisobotlar (D17), audit jurnali (D18), School Mode istisnolari, faol eslatmalar va dars
/// jadvali (sinf tanlovi → sinf haftasi va o'rinbosarlar).
/// `staff/new` — `staff/:staffId` dan oldin.
List<RouteBase> _leaderManageRoutes(GlobalKey<NavigatorState> rootKey) => [
  GoRoute(path: 'emergency', parentNavigatorKey: rootKey, builder: (context, state) => const EmergencyPage()),
  GoRoute(path: 'exceptions', parentNavigatorKey: rootKey, builder: (context, state) => const ExceptionsPage()),
  GoRoute(path: 'reminders', parentNavigatorKey: rootKey, builder: (context, state) => const RemindersPage()),
  GoRoute(
    path: 'students',
    parentNavigatorKey: rootKey,
    builder: (context, state) => StudentSearchPage(forCard: state.uri.queryParameters['for'] == 'card'),
  ),
  GoRoute(
    path: 'students/:studentId',
    parentNavigatorKey: rootKey,
    builder: (context, state) => LeaderStudentPage(studentId: state.pathParameters['studentId']!),
  ),
  GoRoute(path: 'staff', parentNavigatorKey: rootKey, builder: (context, state) => const StaffPage()),
  GoRoute(path: 'staff/new', parentNavigatorKey: rootKey, builder: (context, state) => const NewStaffPage()),
  GoRoute(
    path: 'staff/:staffId',
    parentNavigatorKey: rootKey,
    builder: (context, state) => StaffDetailPage(staffId: state.pathParameters['staffId']!),
  ),
  GoRoute(path: 'payments', parentNavigatorKey: rootKey, builder: (context, state) => const LeaderPaymentsPage()),
  GoRoute(path: 'reports', parentNavigatorKey: rootKey, builder: (context, state) => const LeaderReportsPage()),
  GoRoute(path: 'audit', parentNavigatorKey: rootKey, builder: (context, state) => const LeaderAuditPage()),
  GoRoute(path: 'timetable', parentNavigatorKey: rootKey, builder: (context, state) => const TimetableClassesPage()),
  GoRoute(
    path: 'timetable/:classId',
    parentNavigatorKey: rootKey,
    builder: (context, state) => ClassTimetablePage(
      classId: state.pathParameters['classId']!,
      className: state.uri.queryParameters['name'],
    ),
  ),
];

/// Rahbar «Xabarlar»i ichi (menyu ustida, to'liq ekran): ustoz bildirgan suhbat (D07), rahbarga to'g'ridan-to'g'ri
/// yozilgan suhbat (ustozning suhbat ekrani; orqada sahifa bo'lmasa — rahbar «Xabarlar»iga) va yangi e'lon (D08).
List<RouteBase> _leaderMessageRoutes(GlobalKey<NavigatorState> rootKey) => [
  GoRoute(
    path: 'escalations/:threadId',
    parentNavigatorKey: rootKey,
    builder: (context, state) => LeaderEscalationPage(threadId: state.pathParameters['threadId']!),
  ),
  GoRoute(
    path: 'direct/:threadId',
    parentNavigatorKey: rootKey,
    builder: (context, state) =>
        ThreadPage(threadId: state.pathParameters['threadId']!, backTo: AppRoutes.leaderMessages),
  ),
  GoRoute(path: 'announce', parentNavigatorKey: rootKey, builder: (context, state) => const AnnouncePage()),
];

/// «Sinflarim» ichi: sinf varag'i (E17) — tab ichida (menyu ko'rinadi, kanvasdagidek); bugungi davomat (E18) — ish
/// ekrani, menyu ustida to'liq ekran (boshqa ichki sahifalar kabi).
GoRoute _classRoute(GlobalKey<NavigatorState> rootKey) => GoRoute(
  path: ':classId',
  builder: (context, state) => ClassPage(classId: state.pathParameters['classId']!),
  routes: [
    GoRoute(
      path: 'attendance',
      parentNavigatorKey: rootKey,
      builder: (context, state) => ClassAttendancePage(classId: state.pathParameters['classId']!),
    ),
  ],
);

StatefulShellBranch _branch(
  String path,
  Widget Function(BuildContext context) page, {
  List<RouteBase> routes = const [],
}) => StatefulShellBranch(
  routes: [GoRoute(path: path, builder: (context, state) => page(context), routes: routes)],
);
