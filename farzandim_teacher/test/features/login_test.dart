import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/connect/connect_page.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/login/presentation/login_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';
import '../support/fake_lock.dart';

const _loginPath = '/school/auth/mobile/login';

void main() {
  Future<void> openLogin(WidgetTester tester, FakeServer server, {MemoryStore? store}) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          parvozCoreProvider.overrideWithValue(fakeCore(server, store: store)),
          initialSignedInProvider.overrideWithValue(false),
          ...openLockOverrides(),
        ],
        child: const UstozApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('connect.toLogin')));
    await tester.pumpAndSettle();
    expect(find.byType(LoginPage), findsOneWidget);
  }

  Future<void> fillCredentials(WidgetTester tester) async {
    await tester.enterText(find.byKey(const Key('login.school')), 'tekshiruv');
    await tester.enterText(find.byKey(const Key('login.username')), 'karimova');
    await tester.enterText(find.byKey(const Key('login.password')), 'Parol-2026');
  }

  testWidgets("bo'sh maydonlar — serverga so'rov ketmaydi", (tester) async {
    final server = FakeServer();
    await openLogin(tester, server);

    await tester.tap(find.byKey(const Key('login.submit')));
    await tester.pumpAndSettle();

    expect(find.text('Maktab kodi, login va parolni kiriting.'), findsOneWidget);
    expect(server.count('POST', _loginPath), 0);
  });

  testWidgets("login va parol (2FA siz) — bosh sahifaga o'tadi", (tester) async {
    final server = FakeServer()
      ..on('POST', _loginPath, () => (status: 200, body: FakeServer.grant()))
      ..on('GET', '/school/auth/me', () => (status: 200, body: FakeServer.me()));
    final store = MemoryStore();
    await openLogin(tester, server, store: store);

    await fillCredentials(tester);
    await tester.tap(find.byKey(const Key('login.submit')));
    await tester.pumpAndSettle();

    final body = server.lastBody('POST', _loginPath);
    expect(body?.keys, unorderedEquals(['school', 'username', 'password', 'device']));
    expect(body, containsPair('school', 'tekshiruv'));
    expect(body, containsPair('username', 'karimova'));
    expect(find.byType(HomePage), findsOneWidget);
    expect(store.value?.sessionId, 'sid-1');
  });

  testWidgets("rahbar parol bilan — ulanish kodi yo'li tushuntiriladi, kirish ekranida qoladi", (tester) async {
    final server = FakeServer()..on('POST', _loginPath, () => FakeServer.error(403, ApiErrorCode.leaderCodeOnly));
    await openLogin(tester, server);

    await fillCredentials(tester);
    await tester.tap(find.byKey(const Key('login.submit')));
    await tester.pumpAndSettle();

    expect(find.byType(LoginPage), findsOneWidget);
    expect(find.textContaining('«Ilovaga ulash»'), findsOneWidget);
    expect(find.textContaining('2FA'), findsNothing);
  });

  testWidgets("klaviatura: «Keyingi» keyingi maydonga o'tadi, parolda «Tayyor» kiritadi", (tester) async {
    final server = FakeServer()
      ..on('POST', _loginPath, () => (status: 200, body: FakeServer.grant()))
      ..on('GET', '/school/auth/me', () => (status: 200, body: FakeServer.me()));
    await openLogin(tester, server);

    bool focused(String key) => tester
        .widget<EditableText>(find.descendant(of: find.byKey(Key(key)), matching: find.byType(EditableText)))
        .focusNode
        .hasFocus;

    await tester.enterText(find.byKey(const Key('login.school')), 'tekshiruv');
    await tester.testTextInput.receiveAction(TextInputAction.next);
    await tester.pumpAndSettle();
    expect(focused('login.username'), isTrue);

    await tester.enterText(find.byKey(const Key('login.username')), 'karimova');
    await tester.testTextInput.receiveAction(TextInputAction.next);
    await tester.pumpAndSettle();
    expect(focused('login.password'), isTrue);

    await tester.enterText(find.byKey(const Key('login.password')), 'Parol-2026');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(server.count('POST', _loginPath), 1);
    expect(find.byType(HomePage), findsOneWidget);
  });

  testWidgets("noto'g'ri parol — tushunarli xato, kirish ekranida qoladi", (tester) async {
    final server = FakeServer()..on('POST', _loginPath, () => FakeServer.error(401, ApiErrorCode.invalidCredentials));
    await openLogin(tester, server);

    await fillCredentials(tester);
    await tester.tap(find.byKey(const Key('login.submit')));
    await tester.pumpAndSettle();

    expect(find.byType(LoginPage), findsOneWidget);
    expect(find.text("Maktab kodi, login yoki parol noto'g'ri."), findsOneWidget);
    expect(server.count('POST', _loginPath), 1);
  });

  testWidgets('orqaga — ulanish ekraniga qaytadi', (tester) async {
    await openLogin(tester, FakeServer());

    await tester.tap(find.byKey(const Key('login.back')));
    await tester.pumpAndSettle();

    expect(find.byType(ConnectPage), findsOneWidget);
  });
}
