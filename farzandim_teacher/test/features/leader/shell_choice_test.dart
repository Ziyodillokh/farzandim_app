// Qobiq tanlovi (TZ U52, dizayn R00 / D02): faqat o'qituvchi — o'qituvchi qobig'i; faqat rahbar — rahbar qobig'i; ikkalasi
// — rejim almashtirgich, tanlov eslab qolinadi; ruxsatsiz qobiq manzili o'z bosh sahifasiga qaytariladi.

import 'dart:async';

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/router.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_messages_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/manage_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/school_page.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_choice_store.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_mode.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_start_page.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../support/fake_core.dart';
import 'support.dart';

const _teacherTabs = ['Bugun', 'Xabarlar', 'Uy ishi', 'Sinflarim'];
const _leaderTabs = ['Maktab', 'Davomat', 'Xabarlar', 'Boshqaruv'];

Future<void> _go(WidgetTester tester, String location) async {
  ProviderScope.containerOf(tester.element(find.byType(UstozApp))).read(routerProvider).go(location);
  await settle(tester);
}

String _location(WidgetTester tester) => ProviderScope.containerOf(
  tester.element(find.byType(UstozApp)),
).read(routerProvider).routerDelegate.currentConfiguration.uri.path;

void main() {
  group('shellRedirect', () {
    const teacher = ShellMode(shells: {AppShell.teacher});
    const leader = ShellMode(shells: {AppShell.leader});
    const both = ShellMode(shells: {AppShell.teacher, AppShell.leader});
    const legacy = ShellMode(shells: {});

    test("noma'lum — hech qayerga yo'naltirmaydi (`/` da kutish ekrani)", () {
      expect(shellRedirect(const ShellMode.unknown(), AppRoutes.home), isNull);
      expect(shellRedirect(const ShellMode.unknown(), AppRoutes.leader), isNull);
      expect(shellRedirect(const ShellMode.unknown(), AppRoutes.today), isNull);
    });

    test("`/` — qobiqning bosh sahifasi; ikki vakolat — standart rahbar, tanlov bo'lsa o'sha", () {
      expect(shellRedirect(teacher, AppRoutes.home), AppRoutes.today);
      expect(shellRedirect(legacy, AppRoutes.home), AppRoutes.today);
      expect(shellRedirect(leader, AppRoutes.home), AppRoutes.leader);
      expect(shellRedirect(both, AppRoutes.home), AppRoutes.leader);
      expect(
        shellRedirect(const ShellMode(shells: {AppShell.teacher, AppShell.leader}, preferred: AppShell.teacher), '/'),
        AppRoutes.today,
      );
    });

    test('ruxsatsiz qobiq manzili — bosh sahifaga; ruxsatlisi va umumiy sahifalar — joyida', () {
      expect(shellRedirect(teacher, AppRoutes.leaderClass('c-1')), AppRoutes.today);
      expect(shellRedirect(leader, AppRoutes.classPage('c-1')), AppRoutes.leader);
      expect(shellRedirect(leader, AppRoutes.today), AppRoutes.leader);
      expect(shellRedirect(leader, AppRoutes.leaderAttendance), isNull);
      expect(shellRedirect(leader, AppRoutes.profile), isNull);
      expect(shellRedirect(leader, AppRoutes.notifications), isNull);
      expect(shellRedirect(teacher, AppRoutes.homework), isNull);
      // Ikki vakolat: push o'z qobig'ini ochadi.
      expect(shellRedirect(both, AppRoutes.classPage('c-1')), isNull);
      expect(shellRedirect(both, AppRoutes.leaderClass('c-1')), isNull);
      // `/leaderboard` kabi o'xshash manzil rahbar manzili emas.
      expect(isLeaderPath('/leaderboard'), isFalse);
    });

    test("faqat rahbar: ota-ona suhbati (push) — rahbar «Xabarlar»ida; ikki vakolatli — o'qituvchi qobig'ida", () {
      expect(shellRedirect(leader, AppRoutes.thread('t-1')), AppRoutes.leaderThread('t-1'));
      expect(shellRedirect(leader, AppRoutes.thread('a b/c')), AppRoutes.leaderThread('a b/c'));
      expect(shellRedirect(leader, AppRoutes.messages), AppRoutes.leaderMessages);
      expect(shellRedirect(leader, AppRoutes.leaderThread('t-1')), isNull);
      // Suhbatdan boshqa xabarlar manzili — bosh sahifaga.
      expect(shellRedirect(leader, '${AppRoutes.messages}/other'), AppRoutes.leader);
      expect(shellRedirect(both, AppRoutes.thread('t-1')), isNull);
      expect(shellRedirect(teacher, AppRoutes.thread('t-1')), isNull);
      expect(shellRedirect(legacy, AppRoutes.messages), isNull);
    });
  });

  group('ShellChoiceStore', () {
    test("telefon xotirasida saqlanadi va qayta o'qiladi; boshqa xodim — oldingi rejim tashlanadi", () async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      ShellChoiceStore(prefs)
        ..rememberShells('staff-1', {AppShell.teacher, AppShell.leader})
        ..rememberMode(AppShell.teacher);
      await Future<void>.delayed(Duration.zero);

      final reopened = ShellChoiceStore(prefs);
      expect(reopened.shells, {AppShell.teacher, AppShell.leader});
      expect(reopened.mode, AppShell.teacher);

      reopened.rememberShells('staff-1', {AppShell.teacher, AppShell.leader});
      expect(reopened.mode, AppShell.teacher);
      reopened.rememberShells('staff-2', {AppShell.leader});
      expect(reopened.mode, isNull);
      await Future<void>.delayed(Duration.zero);
      expect(ShellChoiceStore(prefs).shells, {AppShell.leader});

      // Chiqishda tashlanadi.
      reopened.forget();
      expect(reopened.shells, isNull);
      await Future<void>.delayed(Duration.zero);
      expect(ShellChoiceStore(prefs).shells, isNull);
      expect(prefs.getKeys(), isEmpty);
    });

    test("buzilgan yozuv — bo'sh deb olinadi", () async {
      SharedPreferences.setMockInitialValues({ShellChoiceStore.shellsKey: 'LEADER', ShellChoiceStore.modeKey: 'x'});
      final store = ShellChoiceStore(await SharedPreferences.getInstance());
      expect(store.shells, isNull);
      expect(store.mode, isNull);
    });
  });

  testWidgets("faqat o'qituvchi — «Bugun» va o'qituvchi tablari; rahbar manzili ochilmaydi", (tester) async {
    final server = leaderServer(shells: ['TEACHER']);
    await pumpLeaderApp(tester, server);

    expect(find.byType(HomePage), findsOneWidget);
    expect(tabLabels(tester), _teacherTabs);
    expect(_location(tester), AppRoutes.today);

    await _go(tester, AppRoutes.leaderClass('c-6b'));
    expect(_location(tester), AppRoutes.today);
    expect(server.count('GET', homePath), 0);
    expect(server.count('GET', classDayPath('c-6b')), 0);
  });

  testWidgets("faqat rahbar — «Maktab» va 4 tab; o'qituvchi manzili rahbar bosh sahifasiga", (tester) async {
    final server = leaderServer();
    await pumpLeaderApp(tester, server);

    expect(find.byType(SchoolPage), findsOneWidget);
    expect(find.byType(HomePage), findsNothing);
    expect(tabLabels(tester), _leaderTabs);
    expect(_location(tester), AppRoutes.leader);

    await openTab(tester, 'Xabarlar');
    expect(find.byType(LeaderMessagesPage), findsOneWidget);
    await openTab(tester, 'Boshqaruv');
    expect(find.byType(ManagePage), findsOneWidget);

    await _go(tester, AppRoutes.classPage('c-6b'));
    expect(_location(tester), AppRoutes.leader);
    expect(find.byType(SchoolPage), findsOneWidget);

    // Bitta vakolat — avatar rejim varag'ini emas, profilni ochadi.
    await tester.tap(find.byKey(const Key('school.avatar')));
    await settle(tester);
    expect(find.byKey(const Key('shellMode.sheet')), findsNothing);
    expect(find.text('Profil'), findsWidgets);
    expect(find.byKey(const Key('profile.mode')), findsNothing);
  });

  testWidgets(
    "ikkala vakolat — standart rahbar; avatar → rejim varag'i → «Ustoz»; tanlov qayta ochishda saqlanadi; "
    'profil «Rejim» → rahbar',
    (tester) async {
      final store = ShellChoiceStore();
      final server = leaderServer(shells: ['TEACHER', 'LEADER']);
      await pumpLeaderApp(tester, server, store: store);
      expect(find.byType(SchoolPage), findsOneWidget);

      await tester.tap(find.byKey(const Key('school.avatar')));
      await settle(tester);
      expect(find.byKey(const Key('shellMode.sheet')), findsOneWidget);
      await tester.tap(find.byKey(const Key('shellMode.teacher')));
      await settle(tester);

      expect(find.byKey(const Key('shellMode.sheet')), findsNothing);
      expect(find.byType(HomePage), findsOneWidget);
      expect(tabLabels(tester), _teacherTabs);
      expect(store.mode, AppShell.teacher);

      // Rahbar manzili (masalan, push) — rahbar qobig'i ochiladi, tanlov o'zgarmaydi.
      await _go(tester, AppRoutes.leaderAttendance);
      expect(_location(tester), AppRoutes.leaderAttendance);
      expect(store.mode, AppShell.teacher);

      // Ilova qayta ochiladi: eslab qolingan rejim darhol (kutish ekranisiz).
      await tester.pumpWidget(const SizedBox());
      await pumpLeaderApp(tester, leaderServer(shells: ['TEACHER', 'LEADER']), store: store);
      expect(find.byType(HomePage), findsOneWidget);
      expect(_location(tester), AppRoutes.today);

      await _go(tester, AppRoutes.profile);
      final section = find.byKey(const Key('profile.mode'));
      expect(section, findsOneWidget);
      await tester.tap(find.byKey(const Key('shellMode.leader')));
      await settle(tester);
      expect(find.byType(SchoolPage), findsOneWidget);
      expect(store.mode, AppShell.leader);
    },
  );

  testWidgets("vakolat noma'lum — kutish ekrani; `/me` kelgach o'z qobig'i", (tester) async {
    final me = Completer<Reply>();
    final server = leaderServer()..on('GET', mePath, () => me.future);
    await pumpLeaderApp(tester, server, settleApp: false);
    for (var i = 0; i < 5; i++) {
      await tester.pump(const Duration(milliseconds: 20));
    }
    expect(find.byKey(const Key('shell.start')), findsOneWidget);
    expect(find.byKey(const Key('shell.tabs')), findsNothing);

    me.complete((status: 200, body: leaderMe(['LEADER'])));
    await settle(tester);
    expect(find.byType(SchoolPage), findsOneWidget);
  });

  testWidgets("`/me` o'qilmadi va eslab qolingani yo'q — qobiq taxmin qilinmaydi: xato va «Qayta urinish»", (
    tester,
  ) async {
    final server = leaderServer()..on('GET', mePath, () => FakeServer.error(500, 'INTERNAL'));
    await pumpLeaderApp(tester, server);
    // Faqat rahbar direktor o'qituvchi «Bugun» iga tushmaydi.
    expect(find.byType(HomePage), findsNothing);
    expect(find.byKey(const Key('shell.start.error')), findsOneWidget);

    server.on('GET', mePath, () => (status: 200, body: leaderMe(['LEADER'])));
    await tester.tap(find.byKey(const Key('shell.start.retry')));
    await settle(tester);
    expect(find.byType(SchoolPage), findsOneWidget);
    expect(find.byKey(const Key('shell.start')), findsNothing);
  });

  testWidgets('`/me` javobi kechiksa — ${shellStartGrace.inSeconds} s dan keyin izoh va «Qayta urinish»', (
    tester,
  ) async {
    final stalled = Completer<Reply>();
    final server = leaderServer()..on('GET', mePath, () => stalled.future);
    await pumpLeaderApp(tester, server, settleApp: false);
    await tester.pump(const Duration(seconds: 1));
    expect(find.byKey(const Key('shell.start')), findsOneWidget);
    expect(find.byKey(const Key('shell.start.retry')), findsNothing);

    await tester.pump(shellStartGrace);
    expect(find.byKey(const Key('shell.start.slow')), findsOneWidget);
    expect(find.byKey(const Key('shell.start.retry')), findsOneWidget);

    server.on('GET', mePath, () => (status: 200, body: leaderMe(['TEACHER'])));
    await tester.tap(find.byKey(const Key('shell.start.retry')));
    await settle(tester);
    expect(find.byType(HomePage), findsOneWidget);
    stalled.complete((status: 200, body: leaderMe(['TEACHER'])));
    await settle(tester);
  });

  testWidgets("`/me` o'qilmadi, lekin qobiq eslab qolingan — rahbar qobig'i internetsiz ham", (tester) async {
    final store = ShellChoiceStore()..rememberShells('staff-1', {AppShell.leader});
    final server = leaderServer()..on('GET', mePath, () => FakeServer.error(500, 'INTERNAL'));
    await pumpLeaderApp(tester, server, store: store);
    expect(find.byType(SchoolPage), findsOneWidget);
  });
}
