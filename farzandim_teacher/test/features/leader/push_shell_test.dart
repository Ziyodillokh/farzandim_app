// Bosilgan push → qobiq yo'nalishi (`shellRedirect`): har push toifasining manzili (`core/push/push_routes.dart`) —
// o'qituvchi manzili (faqat rahbar xodimda o'z bosh sahifasiga, aylanmasdan; ota-ona xabari esa — rahbar «Xabarlar»idagi
// o'sha suhbat; ikki vakolatlida — o'qituvchi qobig'ida, tanlov o'zgarmaydi), rahbariyatga bildirilgan suhbat — rahbar
// manzili (faqat o'qituvchida — «Bugun» ga), bildirishnomalar lentasi — hammaga.

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/push_taps.dart';
import 'package:farzandim_teacher/app/router.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/push/push_routes.dart';
import 'package:farzandim_teacher/features/classes/presentation/conflicts_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/early_exits_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/conflict_sheet.dart';
import 'package:farzandim_teacher/features/leader/presentation/escalation_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_messages_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/school_page.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_choice_store.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_mode.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_page.dart';
import 'package:farzandim_teacher/features/notifications/presentation/notifications_page.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../attendance/support.dart' show conflictJson, earlyExitJson;
import '../classes/support.dart' show backButton;
import '../messages/thread_fixtures.dart' show detailJson, threadsPath;
import 'messages_support.dart';
import 'support.dart';

const _id = '3f2b8c1e-0d4a-4c6e-9b1f-7a2d5e6c8b90';

Map<String, Object?> _staff(String kind, [Map<String, Object?> fields = const {}]) => {
  'type': StaffPushData.staffPush,
  'kind': kind,
  'count': '1',
  ...fields,
};

/// Har toifa: id bilan va id'siz (ro'yxat) shakli. Yangi toifa qo'shilsa — shu yerga ham.
final Map<String, Map<String, Object?>> _pushes = {
  'ROLLCALL': _staff(StaffPushData.rollCall, {'classId': 'c-6b', 'step': 'START'}),
  'EARLY_EXIT': _staff(StaffPushData.earlyExit, {'earlyExitId': _id, 'classId': 'c-6b'}),
  "EARLY_EXIT (id'siz)": _staff(StaffPushData.earlyExit),
  'ABSENCE_NOTICE': _staff(StaffPushData.absenceNotice, {'absenceNoticeId': _id}),
  "ABSENCE_NOTICE (id'siz)": _staff(StaffPushData.absenceNotice),
  'ATTENDANCE_CONFLICT': _staff(StaffPushData.attendanceConflict, {'conflictId': _id}),
  "ATTENDANCE_CONFLICT (id'siz)": _staff(StaffPushData.attendanceConflict),
  'STEPPED_OUT': _staff(StaffPushData.steppedOut, {'conflictId': _id}),
  'PARENT_MESSAGE': _staff(StaffPushData.parentMessage, {'threadId': _id}),
  "PARENT_MESSAGE (id'siz)": _staff(StaffPushData.parentMessage),
  'HOMEWORK_SUBMITTED': _staff(StaffPushData.homeworkSubmitted, {'classId': 'c-6b'}),
  'ANNOUNCEMENT': _staff(StaffPushData.announcement, {'announcementId': _id}),
  'THREAD_ESCALATED': _staff(StaffPushData.threadEscalated, {'threadId': _id}),
  'STAFF_DIGEST': {'type': StaffPushData.staffDigest},
};

String _location(WidgetTester tester) => ProviderScope.containerOf(
  tester.element(find.byType(UstozApp)),
).read(routerProvider).routerDelegate.currentConfiguration.uri.path;

void main() {
  group("push manzili qobiq yo'nalishidan o'tadi", () {
    const teacher = ShellMode(shells: {AppShell.teacher});
    const legacy = ShellMode(shells: {});
    const leader = ShellMode(shells: {AppShell.leader});
    const both = ShellMode(shells: {AppShell.teacher, AppShell.leader});
    const bothAsTeacher = ShellMode(shells: {AppShell.teacher, AppShell.leader}, preferred: AppShell.teacher);

    for (final MapEntry(key: name, value: data) in _pushes.entries) {
      test(name, () {
        final path = pushRoute(data);
        expect(path, isNotNull);
        final toFeed = path == AppRoutes.notifications;
        if (isLeaderPath(path!)) {
          // Rahbariyatga bildirilgan suhbat (faqat direktorga): rahbar qobig'ida ochiladi; rahbar vakolati yo'q
          // xodimda — o'z bosh sahifasiga, u yerdan boshqa yo'nalish yo'q.
          expect(data['kind'], StaffPushData.threadEscalated);
          for (final mode in [leader, both, bothAsTeacher]) {
            expect(shellRedirect(mode, path), isNull, reason: '$path · ${mode.shells}');
          }
          for (final mode in [teacher, legacy]) {
            expect(shellRedirect(mode, path), AppRoutes.today, reason: '$path · ${mode.shells}');
            expect(shellRedirect(mode, AppRoutes.today), isNull);
          }
          return;
        }
        // Qolganlari — lenta yoki o'qituvchi manzili (`/classes/early-exits…`, `/classes/conflicts…`,
        // `/classes/absence-notices…`, yo'qlama, suhbat, «Uy ishi»).
        expect(isTeacherPath(path), !toFeed, reason: path);

        // O'qituvchi va ikki vakolatli (qaysi rejimda bo'lmasin) — o'z joyida ochiladi.
        for (final mode in [teacher, legacy, both, bothAsTeacher]) {
          expect(shellRedirect(mode, path), isNull, reason: '$path · ${mode.shells}');
        }
        // Faqat rahbar: ota-ona xabari — rahbar «Xabarlar»idagi o'sha suhbat (rahbarga to'g'ridan-to'g'ri yozilgan);
        // boshqa o'qituvchi manzili — «Maktab» ga. U yerdan boshqa yo'nalish yo'q (aylanmaydi).
        final target = shellRedirect(leader, path);
        final expected = toFeed
            ? null
            : data['kind'] == StaffPushData.parentMessage
            ? (data['threadId'] == null ? AppRoutes.leaderMessages : AppRoutes.leaderThread(_id))
            : AppRoutes.leader;
        expect(target, expected, reason: path);
        if (target != null) expect(shellRedirect(leader, target), isNull);
      });
    }
  });

  testWidgets(
    "faqat rahbar: o'qituvchi pushlari «Maktab» ga tushadi (aylanmasdan), ota-ona xabari — rahbar «Xabarlar»iga, lenta "
    "pushlari — lentaga, bildirilgan suhbat — suhbatning o'zi",
    (tester) async {
      final taps = PushTaps();
      addTearDown(taps.dispose);
      final server = leaderMessagesServer()
        ..on('GET', escalationPath(_id), () => (status: 200, body: escalationDetailJson(_id)))
        ..on('GET', '$threadsPath/$_id', () => (status: 200, body: detailJson(_id)));
      await pumpLeaderApp(tester, server, taps: taps);
      expect(find.byType(SchoolPage), findsOneWidget);

      for (final MapEntry(key: name, value: data) in _pushes.entries) {
        taps.open(PushOpen(data['type']! as String, data));
        await settle(tester);
        expect(tester.takeException(), isNull, reason: name);
        expect(taps.pending.value, isNull, reason: name);
        final path = pushRoute(data)!;
        if (data['kind'] == StaffPushData.parentMessage) {
          // Ota-ona xabari — rahbar «Xabarlar»ida (suhbat bo'lsa — o'zi, «Orqaga» — ro'yxatga).
          if (data['threadId'] != null) {
            expect(find.byType(ThreadPage), findsOneWidget, reason: name);
            expect(_location(tester), AppRoutes.leaderThread(_id), reason: name);
            await tester.tap(backButton.first);
            await settle(tester);
          }
          expect(find.byType(LeaderMessagesPage), findsOneWidget, reason: name);
          expect(_location(tester), AppRoutes.leaderMessages, reason: name);
        } else if (isLeaderPath(path)) {
          expect(find.byType(LeaderEscalationPage), findsOneWidget, reason: name);
          expect(_location(tester), AppRoutes.leaderEscalation(_id), reason: name);
          // «Orqaga» — rahbar «Xabarlar»iga.
          await tester.tap(backButton.first);
          await settle(tester);
          expect(find.byType(LeaderMessagesPage), findsOneWidget, reason: name);
          expect(_location(tester), AppRoutes.leaderMessages, reason: name);
        } else if (path == AppRoutes.notifications) {
          expect(find.byType(NotificationsPage), findsOneWidget, reason: name);
          expect(_location(tester), AppRoutes.notifications, reason: name);
          // Lenta `go` bilan ochilgan — «Orqaga» `/` ga (`go(AppRoutes.home)`), u yerdan rahbar «Maktab» iga.
          await tester.tap(backButton.first);
          await settle(tester);
          expect(_location(tester), AppRoutes.leader, reason: name);
        } else {
          expect(find.byType(SchoolPage), findsOneWidget, reason: name);
          expect(_location(tester), AppRoutes.leader, reason: name);
        }
      }
      // O'qituvchi ekranlari umuman qurilmadi — ularning so'rovlari ketmadi.
      expect(server.count('GET', '/school/attendance/conflicts'), 0);
      expect(server.count('GET', '/school/attendance/early-exits'), 0);
      expect(server.count('GET', escalationPath(_id)), 1);
      expect(server.count('GET', '$threadsPath/$_id'), 1);
    },
  );

  testWidgets(
    "ikki vakolat (rahbar rejimida): ziddiyat va erta ketish pushi o'qituvchi qobig'ida ochiladi, tanlov o'zgarmaydi",
    (tester) async {
      final taps = PushTaps();
      addTearDown(taps.dispose);
      final store = ShellChoiceStore();
      final server = leaderServer(shells: ['TEACHER', 'LEADER'])
        ..on(
          'GET',
          '/school/attendance/conflicts',
          () => (status: 200, body: [conflictJson('k1', kind: 'STEPPED_OUT')]),
        )
        ..on('GET', '/school/attendance/early-exits', () => (status: 200, body: [earlyExitJson('e1')]));
      await pumpLeaderApp(tester, server, store: store, taps: taps);
      expect(find.byType(SchoolPage), findsOneWidget);

      taps.open(PushOpen(StaffPushData.staffPush, _staff(StaffPushData.steppedOut, {'conflictId': 'k1'})));
      await settle(tester);
      expect(find.byType(ConflictsPage), findsOneWidget);
      expect(find.byType(ConflictSheet), findsOneWidget);
      expect(_location(tester), AppRoutes.conflict('k1'));

      taps.open(PushOpen(StaffPushData.staffPush, _staff(StaffPushData.earlyExit)));
      await settle(tester);
      expect(find.byType(EarlyExitsPage), findsOneWidget);
      expect(_location(tester), AppRoutes.earlyExits);
      expect(store.mode, isNull, reason: "push tanlovni o'zgartirmaydi");
      expect(tester.takeException(), isNull);

      // Ilovaga qaytish (`/`) — o'sha-o'sha rahbar «Maktab» i.
      ProviderScope.containerOf(tester.element(find.byType(UstozApp))).read(routerProvider).go(AppRoutes.home);
      await settle(tester);
      expect(find.byType(SchoolPage), findsOneWidget);
    },
  );
}
