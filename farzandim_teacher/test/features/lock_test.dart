import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/core/lock/lock_store.dart';
import 'package:farzandim_teacher/features/connect/connect_page.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/lock_screen.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_pad.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_setup.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';
import '../support/fake_lock.dart';

const _revokeOwn = '/school/auth/sessions/sid-1';
const _wrongPin = '246802';

void main() {
  late FakeServer server;
  late MemoryStore sessions;
  late MemoryLockStore locks;
  late DateTime wall;
  late Duration uptime;

  setUp(() {
    server = FakeServer()
      ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
      ..on('POST', '/school/auth/mobile/activate', () => (status: 200, body: FakeServer.grant()))
      ..on('GET', '/school/auth/me', () => (status: 200, body: FakeServer.me()))
      ..on('DELETE', _revokeOwn, () => (status: 204, body: null));
    sessions = MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s'));
    locks = MemoryLockStore(testLockRecord());
    wall = DateTime.utc(2026, 12, 5, 9);
    uptime = const Duration(hours: 1);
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
          lockClockProvider.overrideWithValue(LockClock(now: () => wall, uptime: () => uptime)),
          biometricGateProvider.overrideWithValue(
            FakeBiometricGate(availabilityValue: BiometricAvailability.unsupported),
          ),
        ],
        child: const UstozApp(),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> background(WidgetTester tester, {required Duration wallDelta, required Duration uptimeDelta}) async {
    // Hayot sikli faqat qo'shni holatlarga o'tadi (AppLifecycleListener tekshiradi).
    const [
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.paused,
    ].forEach(tester.binding.handleAppLifecycleStateChanged);
    await tester.pump();
    wall = wall.add(wallDelta);
    uptime += uptimeDelta;
    const [
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ].forEach(tester.binding.handleAppLifecycleStateChanged);
    await tester.pumpAndSettle();
  }

  testWidgets("noldan ochilganda qulf, ostidagi ekran ko'rinmaydi; to'g'ri PIN — bosh sahifa", (tester) async {
    await pumpApp(tester);

    expect(find.byType(LockScreen), findsOneWidget);
    expect(find.byType(HomePage), findsNothing);

    await enterPin(tester, testPin);

    expect(find.byType(LockScreen), findsNothing);
    expect(find.text('Xush kelibsiz, Nigora'), findsOneWidget);
  });

  testWidgets("xato PIN — qolgan urinishlar; hisoblagich omborda, to'g'ri PIN uni nolga qaytaradi", (tester) async {
    await pumpApp(tester);

    await enterPin(tester, _wrongPin);
    expect(find.textContaining('Yana 9 ta urinish qoldi'), findsOneWidget);
    expect(locks.record?.failures, 1);

    await enterPin(tester, _wrongPin);
    expect(find.textContaining('Yana 8 ta urinish qoldi'), findsOneWidget);

    await enterPin(tester, testPin);
    expect(find.byType(HomePage), findsOneWidget);
    expect(locks.record?.failures, 0);
  });

  testWidgets('ilova qayta ochilsa ham urinishlar hisobi saqlanadi', (tester) async {
    locks.value = testLockRecord(failures: 7);
    await pumpApp(tester);

    await enterPin(tester, _wrongPin);

    expect(find.textContaining('Yana 2 ta urinish qoldi'), findsOneWidget);
  });

  testWidgets("10-xato PIN — sessiya serverda yopiladi, telefon tozalanadi, sabab ko'rsatiladi", (tester) async {
    locks.value = testLockRecord(failures: 9);
    await pumpApp(tester);

    await enterPin(tester, _wrongPin);

    expect(server.count('DELETE', _revokeOwn), 1);
    expect(sessions.value, isNull);
    expect(locks.value, isNull);
    expect(find.byType(ConnectPage), findsOneWidget);
    expect(find.textContaining("PIN kod 10 marta noto'g'ri kiritildi"), findsOneWidget);
  });

  testWidgets('oldingi safar urinishlar tugab, tozalash chala qolgan — ishga tushishda darhol tozalanadi', (
    tester,
  ) async {
    locks.value = testLockRecord(failures: 10);
    await pumpApp(tester, boot: LockBoot.exhausted);

    expect(server.count('DELETE', _revokeOwn), 1);
    expect(sessions.value, isNull);
    expect(locks.value, isNull);
    expect(find.byType(ConnectPage), findsOneWidget);
  });

  testWidgets("ulangandan keyin PIN o'rnatiladi: oson PIN rad, mos kelmasa qaytadan", (tester) async {
    sessions = MemoryStore();
    locks = MemoryLockStore();
    await pumpApp(tester, signedIn: false, boot: LockBoot.missing);

    await tester.enterText(find.byKey(const Key('connect.code')), 'ABCD-EFG-HJK');
    await tester.tap(find.byKey(const Key('connect.submit')));
    await tester.pumpAndSettle();
    expect(find.byType(PinSetupPage), findsOneWidget);
    expect(find.byType(HomePage), findsNothing);

    await enterPin(tester, '123456');
    expect(find.textContaining('Oson PIN'), findsOneWidget);

    await enterPin(tester, '802461');
    expect(find.text('PIN kodni takrorlang'), findsOneWidget);
    await enterPin(tester, '802462');
    expect(find.textContaining('mos kelmadi'), findsOneWidget);

    await enterPin(tester, '802461');
    await enterPin(tester, '802461');

    expect(find.byType(PinSetupPage), findsNothing);
    expect(find.byType(HomePage), findsOneWidget);
    expect(locks.record?.failures, 0);
  });

  testWidgets("fon: 5 daqiqadan kam — ochiq; ko'p (devor yoki monoton soat bo'yicha) yoki soat orqaga — qulf", (
    tester,
  ) async {
    await pumpApp(tester);
    await enterPin(tester, testPin);

    await background(tester, wallDelta: const Duration(minutes: 4), uptimeDelta: const Duration(minutes: 4));
    expect(find.byType(LockScreen), findsNothing);

    await background(tester, wallDelta: const Duration(minutes: 6), uptimeDelta: const Duration(minutes: 6));
    expect(find.byType(LockScreen), findsOneWidget);
    await enterPin(tester, testPin);

    // Android'da monoton soat uxlaganda to'xtaydi — devor soati bo'yicha qulflanadi.
    await background(tester, wallDelta: const Duration(minutes: 30), uptimeDelta: const Duration(minutes: 1));
    expect(find.byType(LockScreen), findsOneWidget);
    await enterPin(tester, testPin);

    // Devor soati o'zgartirilgan — monoton soat bo'yicha.
    await background(tester, wallDelta: const Duration(minutes: 1), uptimeDelta: const Duration(minutes: 7));
    expect(find.byType(LockScreen), findsOneWidget);
    await enterPin(tester, testPin);

    await background(tester, wallDelta: const Duration(minutes: -10), uptimeDelta: const Duration(minutes: 1));
    expect(find.byType(LockScreen), findsOneWidget);
  });

  testWidgets("ombor o'qilmasa — qulf ochilmaydi, urinish hisoblanmaydi", (tester) async {
    locks.failReads = true;
    await pumpApp(tester, boot: LockBoot.unreadable);

    await enterPin(tester, testPin);

    expect(find.byType(LockScreen), findsOneWidget);
    expect(find.textContaining("Telefon xotirasini o'qib bo'lmadi"), findsOneWidget);
    expect(find.byType(HomePage), findsNothing);

    locks.failReads = false;
    await enterPin(tester, testPin);
    expect(find.byType(HomePage), findsOneWidget);
  });

  testWidgets('«PIN kodni unutdingizmi?» — chiqish, ulanish ekrani', (tester) async {
    await pumpApp(tester);

    await tester.tap(find.byKey(const Key('lock.forgot')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('lock.forgot.confirm')));
    await tester.pumpAndSettle();

    expect(server.count('DELETE', _revokeOwn), 1);
    expect(sessions.value, isNull);
    expect(find.byType(ConnectPage), findsOneWidget);
  });

  testWidgets("kech topilgan sessiya — ombordagi PIN bilan qulf (yangi PIN o'rnatib chetlab bo'lmaydi)", (
    tester,
  ) async {
    // Ishga tushishda ombor o'qilmagan (Keychain hali ochilmagan); `refresh()` keyin sessiyani topadi.
    await pumpApp(tester, signedIn: false, boot: LockBoot.missing);

    expect(find.byType(LockScreen), findsOneWidget);
    expect(find.byType(PinSetupPage), findsNothing);
    expect(find.byType(HomePage), findsNothing);
  });

  testWidgets("klaviatura: «0» ustun bo'yicha tekis; o'chirish tugmasi; 6-raqamdan keyin bitta chaqiruv", (
    tester,
  ) async {
    final entered = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(body: PinPad(onCompleted: (pin) async => entered.add(pin))),
      ),
    );

    expect(tester.getCenter(find.byKey(const Key('pin.0'))).dx, tester.getCenter(find.byKey(const Key('pin.8'))).dx);

    await enterPin(tester, '13');
    await tester.tap(find.byKey(const Key('pin.backspace')));
    await tester.pump();
    await enterPin(tester, '579024');

    expect(entered, ['157902']);
  });

  group("xavfsiz tomon (sessiya bor, qulf yozuvi yo'q yoki buzilgan)", () {
    testWidgets("ishga tushishda yozuv yo'q — telefon tozalanadi, PIN o'rnatish taklif qilinmaydi", (tester) async {
      locks.value = null;
      await pumpApp(tester, boot: LockBoot.missing);

      expect(find.byType(PinSetupPage), findsNothing);
      expect(server.count('DELETE', _revokeOwn), 1);
      expect(sessions.value, isNull);
      expect(find.byType(ConnectPage), findsOneWidget);
      expect(find.textContaining("Ilova qulfi ma'lumoti topilmadi"), findsOneWidget);
    });

    testWidgets("kech topilgan sessiya, yozuv yo'q — tozalanadi", (tester) async {
      locks.value = null;
      await pumpApp(tester, signedIn: false, boot: LockBoot.missing);

      expect(find.byType(PinSetupPage), findsNothing);
      expect(sessions.value, isNull);
      expect(find.byType(ConnectPage), findsOneWidget);
    });

    testWidgets("qulf ekranida yozuv yo'qolsa yoki buzilsa — PIN tekshirilmaydi, tozalanadi", (tester) async {
      await pumpApp(tester);
      locks.corrupt = true;

      await enterPin(tester, testPin);

      expect(find.byType(HomePage), findsNothing);
      expect(sessions.value, isNull);
      expect(find.byType(ConnectPage), findsOneWidget);
    });

    testWidgets('urinishlar tugagan yozuv — PIN ham kiritilmaydi, ochilishda darhol tozalanadi', (tester) async {
      locks.value = testLockRecord(failures: 10);
      await pumpApp(tester);

      expect(find.byKey(const Key('pin.1')), findsNothing);
      expect(find.byType(HomePage), findsNothing);
      expect(sessions.value, isNull);
      expect(find.textContaining("PIN kod 10 marta noto'g'ri kiritildi"), findsOneWidget);
    });
  });

  testWidgets("yangi ulanish «PIN kutilmoqda» belgisini yozadi; ilova shu orada yopilsa — PIN o'rnatish davom etadi", (
    tester,
  ) async {
    sessions = MemoryStore();
    locks = MemoryLockStore();
    await pumpApp(tester, signedIn: false, boot: LockBoot.missing);
    await tester.enterText(find.byKey(const Key('connect.code')), 'ABCD-EFG-HJK');
    await tester.tap(find.byKey(const Key('connect.submit')));
    await tester.pumpAndSettle();

    expect(locks.value, isA<PendingPin>());

    // Qayta ishga tushish: sessiya va belgi omborda.
    await tester.pumpWidget(const SizedBox());
    await pumpApp(tester, boot: LockBoot.pending);
    expect(find.byType(PinSetupPage), findsOneWidget);
    expect(sessions.value, isNotNull);
  });

  testWidgets('PIN almashtirish faqat tasdiqdan keyin; bir vaqtda ikkinchi tekshiruv rad etiladi', (tester) async {
    await pumpApp(tester);
    final container = ProviderScope.containerOf(tester.element(find.byType(LockScreen)));
    final lock = container.read(lockControllerProvider.notifier);

    await expectLater(lock.createPin('802461'), throwsStateError);

    final first = lock.check(testPin);
    expect(await lock.check(testPin), PinCheck.unavailable);
    expect(await first, PinCheck.accepted);
    await tester.pumpAndSettle();

    await lock.createPin('802461');
    expect(locks.record?.hash, isNot(testLockRecord().hash));

    // Tasdiq bir marta ishlatiladi.
    await expectLater(lock.createPin('802462'), throwsStateError);
  });

  testWidgets("ilova faol bo'lmay qolsa — yopqich (ilovalar ro'yxatidagi rasm uchun); qaytsa — o'z joyida", (
    tester,
  ) async {
    await pumpApp(tester);
    await enterPin(tester, testPin);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    await tester.pump();
    expect(find.byKey(const Key('lock.privacy')), findsOneWidget);
    expect(find.byType(HomePage), findsNothing);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('lock.privacy')), findsNothing);
    expect(find.byType(HomePage), findsOneWidget);
  });
}
