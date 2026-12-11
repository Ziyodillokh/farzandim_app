import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/connect/connect_page.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/status/status_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';
import '../support/fake_lock.dart';

void main() {
  Future<void> pumpApp(WidgetTester tester, ParvozCore core, {required bool signedIn}) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          parvozCoreProvider.overrideWithValue(core),
          initialSignedInProvider.overrideWithValue(signedIn),
          ...openLockOverrides(),
        ],
        child: const UstozApp(),
      ),
    );
    await tester.pumpAndSettle();
  }

  /// Ochiq ilovaga havola keladi (Android `onNewIntent` / iOS `openURL` → `flutter/navigation`).
  Future<void> openLink(WidgetTester tester, String link) async {
    await tester.binding.defaultBinaryMessenger.handlePlatformMessage(
      SystemChannels.navigation.name,
      SystemChannels.navigation.codec.encodeMethodCall(
        MethodCall('pushRouteInformation', {'location': link, 'state': null}),
      ),
      (_) {},
    );
    await tester.pumpAndSettle();
  }

  String codeField(WidgetTester tester) =>
      tester.widget<GTextField>(find.byKey(const Key('connect.code'))).controller!.text;

  testWidgets('ulanmagan → kod → bosh sahifa (ism) → «Chiqish» → yana ulanish ekrani', (tester) async {
    final server = FakeServer()
      ..on('POST', '/school/auth/mobile/activate', () => (status: 200, body: FakeServer.grant()))
      ..on('GET', '/school/auth/me', () => (status: 200, body: FakeServer.me()))
      ..on('DELETE', '/school/auth/sessions/sid-1', () => (status: 204, body: null));
    final store = MemoryStore();
    await pumpApp(tester, fakeCore(server, store: store), signedIn: false);
    expect(find.byType(ConnectPage), findsOneWidget);

    await tester.tap(find.byKey(const Key('connect.submit')));
    await tester.pumpAndSettle();
    expect(find.text('Ulanish kodini kiriting yoki QR kodni skanerlang.'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('connect.code')), 'ABCD-EFG-HJK');
    await tester.tap(find.byKey(const Key('connect.submit')));
    await tester.pumpAndSettle();
    expect(find.byType(HomePage), findsOneWidget);
    expect(find.text('Xush kelibsiz, Nigora'), findsOneWidget);
    expect(store.value?.sessionId, 'sid-1');

    await tester.tap(find.byKey(const Key('home.profile')));
    await tester.pumpAndSettle();
    // Profil ro'yxati faqat ko'ringan qismini chizadi — pastdagi tugmagacha aylantiriladi.
    await tester.scrollUntilVisible(
      find.byKey(const Key('profile.signOut')),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.byKey(const Key('profile.signOut')));
    await tester.pumpAndSettle();
    expect(find.byType(ConnectPage), findsOneWidget);
    expect(server.count('DELETE', '/school/auth/sessions/sid-1'), 1);
    expect(store.value, isNull);
  });

  testWidgets("noto'g'ri kod — tushunarli xato, ulanish ekranida qoladi", (tester) async {
    final server = FakeServer()
      ..on('POST', '/school/auth/mobile/activate', () => FakeServer.error(401, ApiErrorCode.activationExpired));
    await pumpApp(tester, fakeCore(server), signedIn: false);

    await tester.enterText(find.byKey(const Key('connect.code')), 'ABCD-EFG-HJK');
    await tester.tap(find.byKey(const Key('connect.submit')));
    await tester.pumpAndSettle();

    expect(find.byType(ConnectPage), findsOneWidget);
    expect(find.textContaining("Kod muddati o'tgan"), findsOneWidget);
  });

  testWidgets("to'siq (vakolat yo'q) — holat ekrani, sessiya saqlanadi", (tester) async {
    final server = FakeServer()
      ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
      ..on('GET', '/school/auth/me', () => FakeServer.error(403, ApiErrorCode.mobileNoAssignment));
    final store = MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s'));
    await pumpApp(tester, fakeCore(server, store: store), signedIn: true);

    expect(find.byType(BlockedPage), findsOneWidget);
    expect(find.textContaining('biriktirilmagan'), findsOneWidget);
    expect(store.value, isNotNull);
  });

  testWidgets('serverda sessiya yopilgan — tozalanib, sababi bilan ulanish ekrani', (tester) async {
    final server = FakeServer()
      ..on('POST', '/school/auth/mobile/refresh', () => FakeServer.error(401, ApiErrorCode.sessionRevoked));
    final store = MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s'));
    await pumpApp(tester, fakeCore(server, store: store), signedIn: true);

    expect(find.byType(ConnectPage), findsOneWidget);
    expect(find.textContaining('Ilovadan chiqarildingiz'), findsOneWidget);
    expect(store.value, isNull);
  });

  testWidgets("QR havolasi — kod maydonga tushadi, ulanishni xodim o'zi bosadi", (tester) async {
    final server = FakeServer()
      ..on('POST', '/school/auth/mobile/activate', () => (status: 200, body: FakeServer.grant()))
      ..on('GET', '/school/auth/me', () => (status: 200, body: FakeServer.me()));
    await pumpApp(tester, fakeCore(server), signedIn: false);
    await tester.enterText(find.byKey(const Key('connect.code')), 'QOLDA');

    await openLink(tester, 'parvozustoz://activate?code=ABCD-EFG-HJK');

    expect(find.byType(ConnectPage), findsOneWidget);
    expect(codeField(tester), 'ABCD-EFG-HJK');
    expect(find.textContaining('havoladan olindi'), findsOneWidget);
    expect(server.count('POST', '/school/auth/mobile/activate'), 0);

    await openLink(tester, 'parvozustoz://activate?code=WXYZ-EFG-HJK');
    expect(codeField(tester), 'WXYZ-EFG-HJK');

    await tester.tap(find.byKey(const Key('connect.submit')));
    await tester.pumpAndSettle();
    expect(server.lastBody('POST', '/school/auth/mobile/activate')?['code'], 'WXYZ-EFG-HJK');
    expect(find.byType(HomePage), findsOneWidget);
  });

  testWidgets('QR havolasi ilovani yopiq holatdan ochadi — kod maydonda', (tester) async {
    // Android: `getInitialRoute` = `intent.data.toString()`; iOS: dvigatel birinchi kadrdan keyin `pushRouteInformation`.
    tester.platformDispatcher.defaultRouteNameTestValue = 'parvozustoz://activate?code=ABCDEFGHJK';
    addTearDown(tester.platformDispatcher.clearDefaultRouteNameTestValue);
    final server = FakeServer();
    await pumpApp(tester, fakeCore(server), signedIn: false);

    expect(find.byType(ConnectPage), findsOneWidget);
    expect(codeField(tester), 'ABCD-EFG-HJK');
    expect(server.count('POST', '/school/auth/mobile/activate'), 0);
  });

  testWidgets("ulangan telefonga QR havolasi — hech narsa o'zgarmaydi", (tester) async {
    final server = FakeServer()
      ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
      ..on('GET', '/school/auth/me', () => (status: 200, body: FakeServer.me()));
    final store = MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s'));
    await pumpApp(tester, fakeCore(server, store: store), signedIn: true);

    await openLink(tester, 'parvozustoz://activate?code=ABCD-EFG-HJK');

    expect(find.byType(HomePage), findsOneWidget);
    expect(server.count('POST', '/school/auth/mobile/activate'), 0);
    expect(store.value?.sessionId, 'sid-1');
  });
}
