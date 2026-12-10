// Rahbar profili (D19): lavozim, «Xavfsizlik» (2FA holati), «Sozlamalar» (sokin vaqt, shoshilinch) va «Rejim» — faqat
// ikki vakolatli xodimda (Rahbar ↔ Ustoz almashadi), faqat rahbarda — yo'q. Katta shriftda matn uzilmaydi.

import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/school_page.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_choice_store.dart';
import 'package:farzandim_teacher/features/profile/presentation/profile_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import '../../support/readable_text.dart';
import '../attendance/support.dart';
import 'support.dart';

const _prefsPath = '/school/me/notify-prefs';
const _sessionsPath = '/school/auth/sessions';

Map<String, Object?> _prefsJson({bool urgent = false, bool own = true}) => {
  'school': {'quietFrom': '19:00', 'quietTo': '07:30', 'quietSunday': true, 'quietHolidays': true},
  'prefs': {
    if (own) 'quietFrom': '21:00',
    if (own) 'quietTo': '07:00',
    'urgentDuringQuiet': urgent,
  },
};

RecordingServer _server({
  List<String> shells = const ['LEADER'],
  bool totp = true,
  String name = 'Rahmonov Aziz',
  Reply Function()? prefs,
}) => leaderServer(shells: shells)
  ..on(
    'GET',
    mePath,
    () => (
      status: 200,
      body: {
        ...leaderMe(shells, name: name),
        'totpEnabled': totp,
      },
    ),
  )
  ..on('GET', _prefsPath, prefs ?? () => (status: 200, body: _prefsJson()))
  ..on('GET', _sessionsPath, () => (status: 200, body: {'items': <Object?>[]}));

/// Faqat rahbar: avatar to'g'ridan-to'g'ri profilni ochadi.
Future<void> _openProfile(WidgetTester tester) async {
  await tester.tap(find.byKey(const Key('school.avatar')));
  await settle(tester);
  expect(find.byType(ProfilePage), findsOneWidget);
}

Future<void> _scrollTo(WidgetTester tester, Finder target) async {
  if (target.evaluate().isEmpty) {
    await tester.scrollUntilVisible(target, 200, scrollable: find.byType(Scrollable).first);
  }
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets("faqat rahbar: lavozim, 2FA, sozlamalar; «Rejim» yo'q", (tester) async {
    await pumpLeaderApp(tester, _server());
    await _openProfile(tester);

    expect(find.text('Direktor · 24-maktab'), findsOneWidget);
    expect(find.text('XAVFSIZLIK'), findsOneWidget);
    expect(find.byKey(const Key('profile.totp')), findsOneWidget);
    expect(find.text('Yoqilgan'), findsOneWidget);
    expect(find.byKey(const Key('profile.mode')), findsNothing);

    await _scrollTo(tester, find.byKey(const Key('profile.urgent')));
    expect(
      find.descendant(of: find.byKey(const Key('profile.quiet')), matching: find.textContaining('19:00')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: find.byKey(const Key('profile.ownQuiet')), matching: find.textContaining('21:00')),
      findsOneWidget,
    );
  });

  testWidgets("2FA o'chiq — ogohlantiruvchi belgi", (tester) async {
    await pumpLeaderApp(tester, _server(totp: false));
    await _openProfile(tester);
    expect(find.text("O'chiq"), findsOneWidget);
    expect(find.text('Maktab panelida yoqiladi'), findsOneWidget);
  });

  testWidgets("«Shoshilinch» yoqiladi — o'z sokin oynasi ham qayta yuboriladi", (tester) async {
    final server = _server()..on('PUT', _prefsPath, () => (status: 200, body: _prefsJson(urgent: true)));
    await pumpLeaderApp(tester, server);
    await _openProfile(tester);

    await _scrollTo(tester, find.byKey(const Key('profile.urgentSwitch')));
    await tester.tap(find.byKey(const Key('profile.urgentSwitch')));
    await settle(tester);

    expect(server.lastBody('PUT', _prefsPath), {'quietFrom': '21:00', 'quietTo': '07:00', 'urgentDuringQuiet': true});
    expect(find.text('Sokin vaqtda ham shoshilinch bildirishnomalar keladi'), findsOneWidget);
  });

  testWidgets("saqlanmadi — xato joyida, holat o'zgarmaydi", (tester) async {
    final server = _server()..on('PUT', _prefsPath, () => FakeServer.error(503, 'UNAVAILABLE'));
    await pumpLeaderApp(tester, server);
    await _openProfile(tester);

    await _scrollTo(tester, find.byKey(const Key('profile.urgentSwitch')));
    await tester.tap(find.byKey(const Key('profile.urgentSwitch')));
    await settle(tester);

    await _scrollTo(tester, find.byKey(const Key('profile.settings.saveError')));
    expect(find.byKey(const Key('profile.settings.saveError')), findsOneWidget);
    expect(find.text('Sokin vaqtda bildirishnoma kelmaydi'), findsOneWidget);
  });

  testWidgets('sozlamalar yuklanmadi — xato va «Qayta urinish»', (tester) async {
    var fail = true;
    await pumpLeaderApp(
      tester,
      _server(prefs: () => fail ? FakeServer.error(500, 'INTERNAL') : (status: 200, body: _prefsJson())),
    );
    await _openProfile(tester);
    await _scrollTo(tester, find.byKey(const Key('profile.settings.error')));

    fail = false;
    await tester.tap(find.byKey(const Key('profile.settings.retry')));
    await settle(tester);
    await _scrollTo(tester, find.byKey(const Key('profile.urgent')));
    expect(find.byKey(const Key('profile.settings.error')), findsNothing);
  });

  testWidgets("ikki vakolat: rejim varag'i → profil → «Ustoz» o'qituvchi qobig'ini ochadi", (tester) async {
    final store = ShellChoiceStore();
    await pumpLeaderApp(tester, _server(shells: ['TEACHER', 'LEADER']), store: store);
    expect(find.byType(SchoolPage), findsOneWidget);

    await tester.tap(find.byKey(const Key('school.avatar')));
    await settle(tester);
    await tester.tap(find.byKey(const Key('shellMode.profile')));
    await settle(tester);
    expect(find.byType(ProfilePage), findsOneWidget);
    expect(find.byKey(const Key('profile.mode')), findsOneWidget);
    expect(find.byKey(const Key('profile.totp')), findsOneWidget);

    await tester.tap(find.byKey(const Key('shellMode.teacher')));
    await settle(tester);
    expect(find.byType(HomePage), findsOneWidget);
    expect(store.mode, AppShell.teacher);
  });

  for (final scale in [1.6, 2.0]) {
    testWidgets('$scale× shrift: rahbar profili toshmaydi, ism butun', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await loadAppFonts();
      await pumpLeaderApp(tester, _server(name: 'Abdurahmonova Muxlisaxon Baxtiyor qizi'));
      await _openProfile(tester);

      final scrollable = find.byType(Scrollable).first;
      for (var step = 0; step < 6; step++) {
        expectNoMidWordBreaks(tester);
        expectNoClippedText(tester);
        await tester.drag(scrollable, const Offset(0, -400));
        await tester.pumpAndSettle();
      }
      expect(tester.takeException(), isNull);
    });
  }
}
