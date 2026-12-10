// Profil «Sozlamalar» — sokin soatlar (TZ U41), barcha xodimlar uchun: maktab sokin vaqti (har doim amal qiladi), o'z
// oynasi varaqda (saqlash, olib tashlash, tun yarmidan o'tishi), server qoidasi bilan bir xil tekshiruv, server 400 da
// varaq ochiq qoladi; PUT butunicha almashtiradi — oyna va «Shoshilinch» bir-birini o'chirib yubormaydi.

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/profile/presentation/profile_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';
import '../support/fake_lock.dart';
import '../support/readable_text.dart';

const _prefsPath = '/school/me/notify-prefs';
const _wj = '⁠';

/// Server: GET — oxirgi saqlangan sozlama; PUT — tanani saqlab qaytaradi ([failPut] — xato).
FakeServer _server({Map<String, Object?> prefs = const {}, Reply Function()? failPut}) {
  var saved = prefs;
  final server = FakeServer()
    ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
    ..on('GET', '/school/auth/sessions', () => (status: 200, body: {'items': <Object?>[]}))
    ..on('GET', _prefsPath, () => (status: 200, body: FakeServer.notifyPrefs(prefs: saved)));
  server.on('PUT', _prefsPath, () {
    if (failPut != null) return failPut();
    saved = server.lastBody('PUT', _prefsPath) ?? const {};
    return (status: 200, body: FakeServer.notifyPrefs(prefs: saved));
  });
  return server;
}

/// O'qituvchi: «Bugun» → profil → «Sozlamalar».
Future<void> _openSettings(WidgetTester tester, FakeServer server) async {
  tester.view
    ..physicalSize = const Size(1080, 2340)
    ..devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        parvozCoreProvider.overrideWithValue(
          fakeCore(
            server,
            store: MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s')),
          ),
        ),
        initialSignedInProvider.overrideWithValue(true),
        ...openLockOverrides(),
      ],
      child: const UstozApp(),
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.byKey(const Key('home.profile')));
  await tester.pumpAndSettle();
  expect(find.byType(ProfilePage), findsOneWidget);
  await _scrollTo(tester, find.byKey(const Key('profile.urgent')));
}

Future<void> _scrollTo(WidgetTester tester, Finder target) async {
  if (target.evaluate().isEmpty) {
    await tester.scrollUntilVisible(target, 200, scrollable: find.byType(Scrollable).first);
  }
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
}

Future<void> _tap(WidgetTester tester, String key, {int times = 1}) async {
  final target = find.byKey(Key(key));
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
  for (var i = 0; i < times; i++) {
    await tester.tap(target);
    await tester.pump();
  }
  await tester.pumpAndSettle();
}

Finder _inRow(String rowKey, String text) =>
    find.descendant(of: find.byKey(Key(rowKey)), matching: find.textContaining(text));

String _window(String from, String to) => '$from$_wj–$_wj$to';

Future<void> _openSheet(WidgetTester tester) async {
  await _tap(tester, 'profile.ownQuiet');
  expect(find.byKey(const Key('quiet.sheet')), findsOneWidget);
}

void main() {
  testWidgets("o'qituvchi ham ko'radi: maktab sokin vaqti har doim, o'z oynasi qo'shilmagan", (tester) async {
    await _openSettings(tester, _server());

    expect(_inRow('profile.quiet', _window('19:00', '07:30')), findsOneWidget);
    expect(_inRow('profile.quiet', 'har doim amal qiladi'), findsOneWidget);
    expect(_inRow('profile.ownQuiet', "Qo'shilmagan"), findsOneWidget);
    expect(find.text('Qulf'.toUpperCase()), findsOneWidget, reason: "o'qituvchida «Xavfsizlik» emas, «Qulf»");
  });

  testWidgets("o'z oynasini saqlash — «Shoshilinch» o'zgarmaydi", (tester) async {
    final server = _server(prefs: {'urgentDuringQuiet': true});
    await _openSettings(tester, server);
    await _openSheet(tester);

    expect(find.textContaining('qisqartira olmaydi'), findsOneWidget);
    await _tap(tester, 'quiet.from.hour.up');
    await _tap(tester, 'quiet.to.minute.up', times: 2);
    expect(find.text('22'), findsOneWidget);
    await _tap(tester, 'quiet.save');

    expect(server.lastBody('PUT', _prefsPath), {'quietFrom': '22:00', 'quietTo': '07:10', 'urgentDuringQuiet': true});
    expect(find.byKey(const Key('quiet.sheet')), findsNothing);
    expect(_inRow('profile.ownQuiet', _window('22:00', '07:10')), findsOneWidget);
  });

  testWidgets("tun yarmidan o'tadigan oyna; boshlanishi = tugashi — saqlab bo'lmaydi", (tester) async {
    final server = _server();
    await _openSettings(tester, server);
    await _openSheet(tester);

    expect(find.text('21:00 dan ertasi kuni 07:00 gacha'), findsOneWidget);

    await _tap(tester, 'quiet.to.hour.down', times: 10);
    expect(find.text('21:00 dan ertasi kuni 21:00 gacha'), findsNothing);
    expect(find.byKey(const Key('quiet.error')), findsOneWidget);
    expect(find.textContaining("bir xil bo'lmasin"), findsOneWidget);
    await _tap(tester, 'quiet.save');
    expect(server.count('PUT', _prefsPath), 0);

    await _tap(tester, 'quiet.to.hour.down');
    expect(find.text('21:00 dan 20:00 gacha'), findsNothing);
    expect(find.text('21:00 dan ertasi kuni 20:00 gacha'), findsOneWidget);
    await _tap(tester, 'quiet.to.hour.up', times: 3);
    expect(find.text('21:00 dan 23:00 gacha'), findsOneWidget);
    await _tap(tester, 'quiet.save');
    expect(server.lastBody('PUT', _prefsPath), {'quietFrom': '21:00', 'quietTo': '23:00', 'urgentDuringQuiet': false});
  });

  testWidgets("o'z oynasini olib tashlash — faqat maktab sokin vaqti qoladi", (tester) async {
    final server = _server(prefs: {'quietFrom': '21:00', 'quietTo': '07:00', 'urgentDuringQuiet': true});
    await _openSettings(tester, server);
    expect(_inRow('profile.ownQuiet', _window('21:00', '07:00')), findsOneWidget);

    await _openSheet(tester);
    await _tap(tester, 'quiet.remove');

    expect(server.lastBody('PUT', _prefsPath), {'urgentDuringQuiet': true});
    expect(find.byKey(const Key('quiet.sheet')), findsNothing);
    expect(_inRow('profile.ownQuiet', "Qo'shilmagan"), findsOneWidget);
  });

  testWidgets('server 400 — xato varaq ichida, kiritilgani saqlanadi', (tester) async {
    final server = _server(
      failPut: () =>
          (status: 400, body: {'statusCode': 400, 'code': 'VALIDATION', 'message': 'quietTo: errors.form.time'}),
    );
    await _openSettings(tester, server);
    await _openSheet(tester);
    await _tap(tester, 'quiet.from.hour.up');
    await _tap(tester, 'quiet.save');

    expect(find.byKey(const Key('quiet.sheet')), findsOneWidget);
    expect(find.byKey(const Key('quiet.error')), findsOneWidget);
    expect(find.textContaining('Server vaqtni qabul qilmadi'), findsOneWidget);
    expect(find.text('22'), findsOneWidget);
    expect(server.count('PUT', _prefsPath), 1);
  });

  testWidgets('«Shoshilinch» almashtirilganda saqlangan oyna ham yuboriladi', (tester) async {
    final server = _server();
    await _openSettings(tester, server);
    await _openSheet(tester);
    await _tap(tester, 'quiet.from.hour.down');
    await _tap(tester, 'quiet.save');

    await _tap(tester, 'profile.urgentSwitch');
    expect(server.lastBody('PUT', _prefsPath), {'quietFrom': '20:00', 'quietTo': '07:00', 'urgentDuringQuiet': true});
    expect(_inRow('profile.ownQuiet', _window('20:00', '07:00')), findsOneWidget);
  });

  for (final scale in [1.6, 2.0]) {
    testWidgets('$scale× shrift: sozlamalar va varaq toshmaydi', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await loadAppFonts();
      await _openSettings(tester, _server(prefs: {'quietFrom': '21:00', 'quietTo': '07:00'}));
      expectNoMidWordBreaks(tester);
      expectNoClippedText(tester);

      await _openSheet(tester);
      expectNoMidWordBreaks(tester);
      expectNoClippedText(tester);
      await _scrollTo(tester, find.byKey(const Key('quiet.cancel')));
      expectNoMidWordBreaks(tester);
      expectNoClippedText(tester);
      expect(tester.takeException(), isNull);
    });
  }
}
