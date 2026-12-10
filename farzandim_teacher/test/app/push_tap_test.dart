import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/app/push_taps.dart';
import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/core/push/push_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/conflicts_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/conflict_sheet.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/homework/presentation/homework_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/lock_screen.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_page.dart';
import 'package:farzandim_teacher/features/notifications/presentation/notifications_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../features/attendance/support.dart';
import '../support/fake_lock.dart';
import '../support/fake_push.dart';

const _current = '/school/attendance/roll-calls/current';

const _rollCallPush = {'type': 'STAFF_PUSH', 'kind': 'ROLLCALL', 'classId': 'c-6b', 'step': 'START', 'count': '1'};

void main() {
  group('canOpenPushTarget', () {
    const ready = AppGate(signedIn: true);

    bool can({AppGate gate = ready, LockStatus lock = LockStatus.unlocked, AppLifecycleState? life}) =>
        canOpenPushTarget(gate: gate, lock: lock, lifecycle: life ?? AppLifecycleState.resumed);

    test("faqat ulangan, to'siqsiz, yangilashsiz, qulfi ochiq va oldingi plandagi ilovada", () {
      expect(can(), isTrue);
      expect(canOpenPushTarget(gate: ready, lock: LockStatus.unlocked, lifecycle: null), isTrue);
      expect(can(gate: const AppGate(signedIn: false)), isFalse);
      expect(can(gate: ready.withBlock(ApiErrorCode.appDisabled)), isFalse);
      expect(can(gate: ready.withUpdate(const UpdateRequired(minVersion: '2.0.0'))), isFalse);
      for (final lock in [LockStatus.locked, LockStatus.setup, LockStatus.biometricOffer, LockStatus.off]) {
        expect(can(lock: lock), isFalse, reason: '$lock');
      }
      expect(can(life: AppLifecycleState.inactive), isFalse);
      expect(can(life: AppLifecycleState.paused), isFalse);
    });
  });

  group('bosilgan push → ekran', () {
    late RecordingServer server;
    late FakeTransport transport;
    late PushTaps taps;
    late ParvozCore core;

    setUp(() {
      server = RecordingServer()..on('GET', _current, () => (status: 200, body: boardJson()));
      transport = FakeTransport();
      taps = PushTaps();
      addTearDown(taps.dispose);
    });

    /// Push kanali ishga tushadi (bootstrap kabi — ilovadan oldin). Yadro test zonasining ichida yaratiladi.
    void startPush() {
      core = signedInCore(server);
      final push = PushController(core: core, transport: transport, onOpened: taps.open)..start(signedIn: true);
      addTearDown(push.dispose);
    }

    Future<void> pumpApp(WidgetTester tester, {required List<Override> lock}) async {
      tester.view
        ..physicalSize = const Size(1080, 2340)
        ..devicePixelRatio = 3;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            parvozCoreProvider.overrideWithValue(core),
            initialSignedInProvider.overrideWithValue(true),
            pushTapsProvider.overrideWithValue(taps),
            attendanceClockProvider.overrideWithValue(() => testNow),
            ...lock,
          ],
          child: const UstozApp(),
        ),
      );
      await tester.pumpAndSettle();
    }

    /// Qulf ostida ham (Offstage) yo'qlama ekrani qurilmagan bo'lishi kerak.
    Finder rollCallAnywhere() => find.byType(RollCallPage, skipOffstage: false);

    testWidgets("ilova fonda edi — bosilgan «1-dars yo'qlamasi» sinf yo'qlamasini ochadi", (tester) async {
      startPush();
      await pumpApp(tester, lock: openLockOverrides());
      expect(find.byType(HomePage), findsOneWidget);

      transport.opened.add(_rollCallPush);
      await tester.pumpAndSettle();

      expect(find.byType(RollCallPage), findsOneWidget);
      expect(find.text('6-B · 1-dars · 08:30'), findsOneWidget);
      expect(taps.pending.value, isNull, reason: 'bir marta ochiladi');
    });

    testWidgets("oldingi planda kelgan xabar ekranni almashtirmaydi; classId'siz push — hech narsa", (tester) async {
      startPush();
      await pumpApp(tester, lock: openLockOverrides());

      transport.messages.add(_rollCallPush);
      await tester.pumpAndSettle();
      transport.opened.add(const {'type': 'STAFF_PUSH', 'kind': 'ROLLCALL', 'step': 'START'});
      await tester.pumpAndSettle();

      expect(find.byType(HomePage), findsOneWidget);
      expect(rollCallAnywhere(), findsNothing);
      expect(server.count('GET', _current), 0);
    });

    testWidgets("ziddiyat pushi — ziddiyatlar ro'yxati va shu ziddiyat varag'i", (tester) async {
      server.on(
        'GET',
        '/school/attendance/conflicts',
        () => (status: 200, body: [conflictJson('k1', kind: 'STEPPED_OUT')]),
      );
      startPush();
      await pumpApp(tester, lock: openLockOverrides());

      transport.opened.add(const {'type': 'STAFF_PUSH', 'kind': 'STEPPED_OUT', 'conflictId': 'k1', 'count': '1'});
      await tester.pumpAndSettle();
      await tester.pump(const Duration(milliseconds: 1));
      await tester.pumpAndSettle();

      expect(find.byType(ConflictsPage), findsOneWidget);
      expect(find.byType(ConflictSheet), findsOneWidget);
      expect(find.byKey(const Key('conflict.name')), findsOneWidget);
    });

    testWidgets("xabar, uy ishi, e'lon va ertalabki yig'ma pushlari — o'z ekrani", (tester) async {
      startPush();
      await pumpApp(tester, lock: openLockOverrides());

      Future<void> open(Map<String, Object?> data) async {
        transport.opened.add(data);
        await tester.pumpAndSettle();
        await tester.pump(const Duration(milliseconds: 1));
        await tester.pumpAndSettle();
      }

      await open(const {'type': 'STAFF_PUSH', 'kind': 'PARENT_MESSAGE', 'threadId': 't-1', 'count': '2'});
      expect(find.byType(ThreadPage), findsOneWidget);

      await open(const {'type': 'STAFF_PUSH', 'kind': 'HOMEWORK_SUBMITTED', 'classId': 'c-6b', 'count': '12'});
      expect(find.byType(HomeworkPage), findsOneWidget);

      await open(const {'type': 'STAFF_PUSH', 'kind': 'ANNOUNCEMENT', 'announcementId': 'a-1', 'count': '1'});
      expect(find.byType(NotificationsPage), findsOneWidget);

      await open(const {'type': 'STAFF_DIGEST'});
      expect(find.byType(NotificationsPage), findsOneWidget);
      expect(taps.pending.value, isNull);
    });

    testWidgets("ilovani yopiq holatdan ochdi — avval qulf, PIN dan keyin yo'qlama ekrani", (tester) async {
      transport.initial = _rollCallPush;
      startPush();
      await pumpApp(
        tester,
        lock: [
          lockStoreProvider.overrideWithValue(MemoryLockStore(testLockRecord())),
          initialLockProvider.overrideWithValue(LockBoot.pinSet),
          pinHasherProvider.overrideWithValue(fastHasher),
          biometricGateProvider.overrideWithValue(
            FakeBiometricGate(availabilityValue: BiometricAvailability.unsupported),
          ),
        ],
      );

      expect(find.byType(LockScreen), findsOneWidget);
      expect(taps.pending.value, '/classes/c-6b/rollcall');
      expect(rollCallAnywhere(), findsNothing, reason: 'qulf ostida ham ochilmaydi');
      expect(server.count('GET', _current), 0);

      await enterPin(tester, testPin);

      expect(find.byType(RollCallPage), findsOneWidget);
      expect(find.text('Tasdiqlash · 1 kelmadi'), findsOneWidget);
    });

    testWidgets('fonda turib qulflangan ilova — push manzili PIN dan keyin ochiladi', (tester) async {
      var wall = DateTime.utc(2026, 12, 9, 3);
      var uptime = const Duration(hours: 1);
      startPush();
      await pumpApp(
        tester,
        lock: [
          lockStoreProvider.overrideWithValue(MemoryLockStore(testLockRecord())),
          initialLockProvider.overrideWithValue(LockBoot.pinSet),
          pinHasherProvider.overrideWithValue(fastHasher),
          lockClockProvider.overrideWithValue(LockClock(now: () => wall, uptime: () => uptime)),
          biometricGateProvider.overrideWithValue(
            FakeBiometricGate(availabilityValue: BiometricAvailability.unsupported),
          ),
        ],
      );
      await enterPin(tester, testPin);
      expect(find.byType(HomePage), findsOneWidget);

      // Fonga — 6 daqiqa; bildirishnoma bosiladi (xabar ilova qaytishidan oldin keladi).
      const [
        AppLifecycleState.inactive,
        AppLifecycleState.hidden,
        AppLifecycleState.paused,
      ].forEach(tester.binding.handleAppLifecycleStateChanged);
      await tester.pump();
      wall = wall.add(const Duration(minutes: 6));
      uptime += const Duration(minutes: 6);
      transport.opened.add(_rollCallPush);
      await tester.pump();
      expect(rollCallAnywhere(), findsNothing, reason: 'ilova hali fonda');
      const [
        AppLifecycleState.hidden,
        AppLifecycleState.inactive,
        AppLifecycleState.resumed,
      ].forEach(tester.binding.handleAppLifecycleStateChanged);
      await tester.pumpAndSettle();

      expect(find.byType(LockScreen), findsOneWidget);
      expect(rollCallAnywhere(), findsNothing);

      await enterPin(tester, testPin);
      expect(find.byType(RollCallPage), findsOneWidget);
    });
  });
}
