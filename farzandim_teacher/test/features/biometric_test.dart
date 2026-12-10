import 'dart:async';

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/app_wipe.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/features/connect/connect_page.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/biometric_offer_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/lock_screen.dart';
import 'package:farzandim_teacher/features/profile/presentation/profile_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';
import '../support/fake_lock.dart';

void main() {
  late FakeServer server;
  late MemoryStore sessions;
  late MemoryLockStore locks;
  late FakeBiometricGate biometrics;

  setUp(() {
    server = FakeServer()
      ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
      ..on('POST', '/school/auth/mobile/activate', () => (status: 200, body: FakeServer.grant()))
      ..on('GET', '/school/auth/me', () => (status: 200, body: FakeServer.me()))
      ..on('GET', '/school/auth/sessions', () => (status: 200, body: {'items': <Object>[]}))
      ..on('DELETE', '/school/auth/sessions/sid-1', () => (status: 204, body: null));
    sessions = MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s'));
    locks = MemoryLockStore(testLockRecord(biometrics: true));
    biometrics = FakeBiometricGate(keyExists: true);
  });

  Future<void> pumpApp(WidgetTester tester, {bool signedIn = true, LockBoot boot = LockBoot.pinSet}) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          parvozCoreProvider.overrideWithValue(fakeCore(server, store: sessions)),
          initialSignedInProvider.overrideWithValue(signedIn),
          lockStoreProvider.overrideWithValue(locks),
          initialLockProvider.overrideWithValue(boot),
          pinHasherProvider.overrideWithValue(fastHasher),
          biometricGateProvider.overrideWithValue(biometrics),
        ],
        child: const UstozApp(),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> connectAndSetPin(WidgetTester tester) async {
    sessions = MemoryStore();
    locks = MemoryLockStore();
    biometrics.keyExists = false;
    await pumpApp(tester, signedIn: false, boot: LockBoot.missing);
    await tester.enterText(find.byKey(const Key('connect.code')), 'ABCD-EFG-HJK');
    await tester.tap(find.byKey(const Key('connect.submit')));
    await tester.pumpAndSettle();
    await enterPin(tester, '802461');
    await enterPin(tester, '802461');
  }

  group('PIN dan keyingi taklif', () {
    testWidgets('yoqilsa — kalit yaratiladi, yozuvda belgi, bosh sahifa', (tester) async {
      await connectAndSetPin(tester);
      expect(find.byType(BiometricOfferPage), findsOneWidget);

      await tester.tap(find.byKey(const Key('biometricOffer.enable')));
      await tester.pumpAndSettle();

      expect(biometrics.calls, contains('enable'));
      expect(locks.record?.biometrics, isTrue);
      expect(find.byType(HomePage), findsOneWidget);
    });

    testWidgets('«Keyinroq» — biometriyasiz bosh sahifa', (tester) async {
      await connectAndSetPin(tester);

      await tester.tap(find.byKey(const Key('biometricOffer.skip')));
      await tester.pumpAndSettle();

      expect(biometrics.calls, isNot(contains('enable')));
      expect(locks.record?.biometrics, isFalse);
      expect(find.byType(HomePage), findsOneWidget);
    });

    testWidgets('bekor qilinsa — biometriyasiz ochiladi', (tester) async {
      biometrics.next = BiometricResult.cancelled;
      await connectAndSetPin(tester);

      await tester.tap(find.byKey(const Key('biometricOffer.enable')));
      await tester.pumpAndSettle();

      expect(locks.record?.biometrics, isFalse);
      expect(biometrics.keyExists, isFalse);
      expect(find.byType(HomePage), findsOneWidget);
    });

    testWidgets("kuchli biometriya yo'q — taklif yo'q", (tester) async {
      biometrics.availabilityValue = BiometricAvailability.unsupported;
      await connectAndSetPin(tester);

      expect(find.byType(BiometricOfferPage), findsNothing);
      expect(find.byType(HomePage), findsOneWidget);
    });
  });

  group('qulfni ochish', () {
    testWidgets("noldan ochilganda biometriya oynasi o'zi chiqadi; muvaffaqiyat — hisoblagich nolga", (tester) async {
      locks.value = testLockRecord(biometrics: true, failures: 3);
      await pumpApp(tester);

      expect(biometrics.calls.where((call) => call == 'authenticate'), hasLength(1));
      expect(find.byType(HomePage), findsOneWidget);
      expect(locks.record?.failures, 0);
    });

    testWidgets('bekor qilsa — qulf qoladi, PIN ishlaydi, tugma bilan qayta urinish mumkin', (tester) async {
      biometrics.next = BiometricResult.cancelled;
      await pumpApp(tester);
      expect(find.byType(LockScreen), findsOneWidget);
      expect(find.byKey(const Key('lock.message')), findsNothing);

      biometrics.next = BiometricResult.success;
      await tester.tap(find.byKey(const Key('lock.biometric')));
      await tester.pumpAndSettle();

      expect(find.byType(HomePage), findsOneWidget);
    });

    testWidgets("barmoq izlari o'zgargan — biometriya o'chadi, PIN so'raladi", (tester) async {
      biometrics.next = BiometricResult.invalidated;
      await pumpApp(tester);

      expect(find.textContaining("barmoq izlari yoki yuz o'zgargan"), findsOneWidget);
      expect(find.byKey(const Key('lock.biometric')), findsNothing);
      expect(locks.record?.biometrics, isFalse);

      await enterPin(tester, testPin);
      expect(find.byType(HomePage), findsOneWidget);
    });

    testWidgets("tizim to'xtatgan (ko'p urinish) — PIN bilan", (tester) async {
      biometrics.next = BiometricResult.lockout;
      await pumpApp(tester);

      expect(find.textContaining("vaqtincha to'xtatildi"), findsOneWidget);
      await enterPin(tester, testPin);
      expect(find.byType(HomePage), findsOneWidget);
    });

    testWidgets("biometriya yoqilmagan — oyna chiqmaydi, tugma yo'q", (tester) async {
      locks.value = testLockRecord();
      await pumpApp(tester);

      expect(biometrics.calls, isNot(contains('authenticate')));
      expect(find.byKey(const Key('lock.biometric')), findsNothing);
    });
  });

  group('Profil', () {
    Future<void> openProfile(WidgetTester tester) async {
      await pumpApp(tester);
      await tester.tap(find.byKey(const Key('home.profile')));
      await tester.pumpAndSettle();
      expect(find.byType(ProfilePage), findsOneWidget);
    }

    testWidgets("o'chirish — kalit o'chadi, yozuvda belgi yo'q", (tester) async {
      await openProfile(tester);

      await tester.tap(find.byKey(const Key('profile.biometric')));
      await tester.pumpAndSettle();

      expect(biometrics.calls, contains('disable'));
      expect(locks.record?.biometrics, isFalse);
    });

    testWidgets("yoqish — avval PIN tasdig'i", (tester) async {
      locks.value = testLockRecord();
      biometrics.keyExists = false;
      await pumpApp(tester);
      await enterPin(tester, testPin);
      await tester.tap(find.byKey(const Key('home.profile')));
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('profile.biometric')));
      await tester.pumpAndSettle();
      expect(biometrics.calls, isNot(contains('enable')));
      await enterPin(tester, testPin);

      expect(biometrics.calls, contains('enable'));
      expect(locks.record?.biometrics, isTrue);
      expect(find.byType(ProfilePage), findsOneWidget);
    });

    testWidgets("hisobni o'chirishni biometriya bilan tasdiqlash", (tester) async {
      server.on('POST', '/school/auth/deletion-request', () => (status: 201, body: <String, Object?>{}));
      await openProfile(tester);

      await tester.scrollUntilVisible(
        find.byKey(const Key('profile.delete')),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.byKey(const Key('profile.delete')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('profile.delete.confirm')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('pinConfirm.biometric')));
      await tester.pumpAndSettle();

      expect(server.count('POST', '/school/auth/deletion-request'), 1);
      expect(find.byType(ConnectPage), findsOneWidget);
    });
  });

  testWidgets("tozalash qadami biometriya kalitini ham, qulf yozuvini ham o'chiradi", (tester) async {
    final core = fakeCore(server, store: sessions);
    registerAppWipeSteps(core, lockStore: locks, biometrics: biometrics);

    final report = await core.wipe.run();

    expect(report.isClean, isTrue);
    expect(biometrics.keyExists, isFalse);
    expect(locks.value, isNull);
  });

  group('poyga va osilib qolish', () {
    testWidgets('native oyna javob bermasa — 2 daqiqadan keyin PIN klaviaturasi ishlaydi', (tester) async {
      biometrics.hold = Completer<BiometricResult>().future;
      await pumpApp(tester);

      await enterPin(tester, testPin);
      expect(find.byType(HomePage), findsNothing, reason: 'oyna ochiq — boshqa tekshiruv kutadi');

      await tester.pump(const Duration(minutes: 3));
      await tester.pumpAndSettle();
      await enterPin(tester, testPin);
      expect(find.byType(HomePage), findsOneWidget);
    });

    testWidgets('yoqish oynasi ochiq turganda qulf tushsa — natija ilovani ochib yubormaydi', (tester) async {
      var wall = DateTime.utc(2026, 12, 5, 9);
      var uptime = const Duration(hours: 1);
      locks.value = testLockRecord();
      biometrics.keyExists = false;
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            parvozCoreProvider.overrideWithValue(fakeCore(server, store: sessions)),
            initialSignedInProvider.overrideWithValue(true),
            lockStoreProvider.overrideWithValue(locks),
            initialLockProvider.overrideWithValue(LockBoot.pinSet),
            pinHasherProvider.overrideWithValue(fastHasher),
            biometricGateProvider.overrideWithValue(biometrics),
            lockClockProvider.overrideWithValue(LockClock(now: () => wall, uptime: () => uptime)),
          ],
          child: const UstozApp(),
        ),
      );
      await tester.pumpAndSettle();
      await enterPin(tester, testPin);
      await tester.tap(find.byKey(const Key('home.profile')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('profile.biometric')));
      await tester.pumpAndSettle();
      final prompt = Completer<BiometricResult>();
      biometrics.hold = prompt.future;
      await enterPin(tester, testPin);

      // Oyna ochiq: ilova fonga ketdi va 6 daqiqadan keyin qaytdi — qulf.
      const [
        AppLifecycleState.inactive,
        AppLifecycleState.hidden,
        AppLifecycleState.paused,
      ].forEach(tester.binding.handleAppLifecycleStateChanged);
      wall = wall.add(const Duration(minutes: 6));
      uptime += const Duration(minutes: 6);
      const [
        AppLifecycleState.hidden,
        AppLifecycleState.inactive,
        AppLifecycleState.resumed,
      ].forEach(tester.binding.handleAppLifecycleStateChanged);
      await tester.pumpAndSettle();
      expect(find.byType(LockScreen), findsOneWidget);

      prompt.complete(BiometricResult.cancelled);
      await tester.pumpAndSettle();
      expect(find.byType(LockScreen), findsOneWidget);
      expect(find.byType(ProfilePage), findsNothing);
    });

    testWidgets('oyna davomida yozuv tozalansa — muvaffaqiyat uni qayta tiklamaydi', (tester) async {
      final prompt = Completer<BiometricResult>();
      biometrics.hold = prompt.future;
      await pumpApp(tester);

      locks.value = null;
      prompt.complete(BiometricResult.success);
      await tester.pumpAndSettle();

      expect(locks.value, isNull);
    });
  });
}
