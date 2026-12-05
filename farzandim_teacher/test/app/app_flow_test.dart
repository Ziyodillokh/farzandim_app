import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/connect/connect_page.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/status/status_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';

void main() {
  Future<void> pumpApp(WidgetTester tester, ParvozCore core, {required bool signedIn}) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          parvozCoreProvider.overrideWithValue(core),
          initialSignedInProvider.overrideWithValue(signedIn),
        ],
        child: const UstozApp(),
      ),
    );
    await tester.pumpAndSettle();
  }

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
    expect(find.text('Ulanish kodini kiriting.'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('connect.code')), 'ABCD-EFG-HJK');
    await tester.tap(find.byKey(const Key('connect.submit')));
    await tester.pumpAndSettle();
    expect(find.byType(HomePage), findsOneWidget);
    expect(find.text('Rahimova Nigora'), findsOneWidget);
    expect(store.value?.sessionId, 'sid-1');

    await tester.tap(find.byKey(const Key('home.signOut')));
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
}
