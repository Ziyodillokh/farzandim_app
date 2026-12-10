// Qayta tasdiq oynasi (`app/step_up_prompt.dart`): haqiqiy ilova, yadro (`StepUpInterceptor`) va PIN sahifasi. So'rov —
// `ApiClient.post(..., stepUp: true)` (erta ketish qarori kabi).

import 'dart:async';

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/app/step_up_prompt.dart';
import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_confirm_page.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../features/attendance/support.dart';
import '../features/classes/support.dart';
import '../support/fake_lock.dart';

const _e1 = '/school/attendance/early-exits/e1/decision';
const _e2 = '/school/attendance/early-exits/e2/decision';
const _approve = {'approve': true, 'confirm': true};
const _exitReason = 'Erta ketish qarorini PIN kod bilan tasdiqlang';

/// Ochiq ilova, lekin test uni istalgan paytda qulflaydi (qulf qatlami yoki fonda uzoq turish natijasi bilan bir xil).
class _LockableLock extends OpenLock {
  void lockNow() => state = const AppLockState(LockStatus.locked);
}

/// Fonda yuborilgan so'rov natijasi.
class _Sent {
  Object? value;
  Object? error;
  bool get done => value != null || error != null;
}

final Finder _promptPage = find.byType(PinConfirmPage, skipOffstage: false);

void main() {
  late RecordingServer server;
  late ParvozCore core;
  late ProviderContainer container;

  Future<void> pumpApp(WidgetTester tester) async {
    tester.view
      ..physicalSize = const Size(1080, 2340)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    core = signedInCore(server);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          parvozCoreProvider.overrideWithValue(core),
          initialSignedInProvider.overrideWithValue(true),
          lockStoreProvider.overrideWithValue(MemoryLockStore(testLockRecord())),
          pinHasherProvider.overrideWithValue(fastHasher),
          biometricGateProvider.overrideWithValue(
            FakeBiometricGate(availabilityValue: BiometricAvailability.unsupported),
          ),
          lockControllerProvider.overrideWith(_LockableLock.new),
          attendanceClockProvider.overrideWithValue(() => testNow),
        ],
        child: const UstozApp(),
      ),
    );
    await tester.pumpAndSettle();
    container = ProviderScope.containerOf(tester.element(find.byType(UstozApp)));
  }

  _Sent send(String path) {
    final sent = _Sent();
    unawaited(
      core.api
          .post(path, data: _approve, stepUp: true)
          .then((value) => sent.value = value ?? 'empty', onError: (Object error) => sent.error = error),
    );
    return sent;
  }

  setUp(() {
    server = classesServer()
      ..on('POST', _e1, () => (status: 200, body: earlyExitDecisionJson('e1', status: 'APPROVED')))
      ..on('POST', _e2, () => (status: 200, body: earlyExitDecisionJson('e2', status: 'APPROVED')));
  });

  group("stepUpReason — izoh so'rov yo'li bo'yicha", () {
    test("erta ketish qarori — o'z matni (`/api` asosi va id e'tiborsiz)", () {
      expect(stepUpReason(const StepUpContext(method: 'POST', path: '/api$_e1')), _exitReason);
      expect(
        stepUpReason(const StepUpContext(method: 'POST', path: '/school/attendance/early-exits/x-9/decision')),
        _exitReason,
      );
    });

    test("boshqa metod yoki noma'lum yo'l — umumiy matn", () {
      expect(stepUpReason(const StepUpContext(method: 'GET', path: '/api$_e1')), stepUpDefaultReason);
      expect(
        stepUpReason(const StepUpContext(method: 'POST', path: '/api/school/leader/approve')),
        stepUpDefaultReason,
      );
      expect(
        stepUpReason(const StepUpContext(method: 'POST', path: '/api/school/attendance/early-exits/e1')),
        stepUpDefaultReason,
      );
    });

    test("yangi yo'l — xaritaga bitta qator (`:nom` — istalgan bo'lak)", () {
      const reasons = {'DELETE /school/staff/:id/cards/:cardId': 'Kartani PIN kod bilan bekor qiling'};

      expect(
        stepUpReason(
          const StepUpContext(method: 'DELETE', path: '/api/school/staff/s1/cards/c9'),
          reasons: reasons,
        ),
        'Kartani PIN kod bilan bekor qiling',
      );
      expect(
        stepUpReason(
          const StepUpContext(method: 'DELETE', path: '/api/school/staff/s1/cards'),
          reasons: reasons,
        ),
        stepUpDefaultReason,
      );
    });
  });

  testWidgets("oyna ochiladi, PIN to'g'ri — so'rov X-Step-Up imzosi bilan ketadi", (tester) async {
    await pumpApp(tester);

    final sent = send(_e1);
    await settleRequests(tester);
    expect(_promptPage, findsOneWidget);
    expect(find.text(_exitReason), findsOneWidget);
    expect(server.count('POST', _e1), 0);

    await enterPin(tester, testPin);
    await settleRequests(tester);

    expect(_promptPage, findsNothing);
    expect(sent.error, isNull);
    expect(sent.done, isTrue);
    expect(server.last('POST', _e1)!.headers['X-Step-Up'], isA<String>());
    expect(server.lastBody('POST', _e1), _approve);
  });

  testWidgets("oyna yopildi — StepUpCancelledFailure, so'rov serverga ketmaydi", (tester) async {
    await pumpApp(tester);

    final sent = send(_e1);
    await settleRequests(tester);
    await tester.tap(find.byKey(const Key('pinConfirm.close')));
    await settleRequests(tester);

    expect(_promptPage, findsNothing);
    expect(sent.error, isA<StepUpCancelledFailure>());
    expect(server.count('POST', _e1), 0);
    expect(container.read(stepUpPromptProvider).isOpen, isFalse);
  });

  group("bir vaqtda bir nechta so'rov — bitta oyna", () {
    testWidgets("ikki qaror birga — bitta PIN sahifasi, bitta tasdiq ikkalasiga; har biri o'z imzosi bilan", (
      tester,
    ) async {
      await pumpApp(tester);

      final first = send(_e1);
      final second = send(_e2);
      await settleRequests(tester);
      expect(_promptPage, findsOneWidget);

      await enterPin(tester, testPin);
      await settleRequests(tester);

      expect(_promptPage, findsNothing);
      expect([first.error, second.error], [isNull, isNull]);
      expect([first.done, second.done], [isTrue, isTrue]);
      final signatures = [
        server.last('POST', _e1)!.headers['X-Step-Up'],
        server.last('POST', _e2)!.headers['X-Step-Up'],
      ];
      expect(signatures, everyElement(isA<String>()));
      // Imzo so'rov yo'li va yangi nonce bilan — bitta tasdiq, lekin har so'rov alohida imzolangan.
      expect(signatures.first, isNot(signatures.last));
    });

    testWidgets("oyna ochiq turganda yana so'ralsa — ikkinchi sahifa ochilmaydi, ikkalasi bir natijani oladi", (
      tester,
    ) async {
      await pumpApp(tester);
      final host = container.read(stepUpPromptProvider);
      final answers = <bool>[];

      unawaited(host.ask(const StepUpContext(method: 'POST', path: '/api$_e1')).then(answers.add));
      await tester.pumpAndSettle();
      unawaited(host.ask(const StepUpContext(method: 'POST', path: '/api/school/leader/approve')).then(answers.add));
      await tester.pumpAndSettle();
      expect(_promptPage, findsOneWidget);
      expect(find.text(_exitReason), findsOneWidget);

      await enterPin(tester, testPin);

      expect(answers, [true, true]);
      expect(host.isOpen, isFalse);

      // Keyingi so'rov — yangi oyna (eski natija qayta ishlatilmaydi).
      unawaited(host.ask(const StepUpContext(method: 'POST', path: '/api/school/leader/approve')).then(answers.add));
      await tester.pumpAndSettle();
      expect(find.text(stepUpDefaultReason), findsOneWidget);
      await tester.tap(find.byKey(const Key('pinConfirm.close')));
      await tester.pumpAndSettle();
      expect(answers, [true, true, false]);
    });
  });

  group("oyna ochiq turganda ilova qulflandi yoki sessiya tugadi — oyna yopiladi, so'rov bekor", () {
    testWidgets('qulf — sahifa olib tashlanadi, StepUpCancelledFailure; qulfli ilovada oyna ochilmaydi', (
      tester,
    ) async {
      await pumpApp(tester);

      final sent = send(_e1);
      await settleRequests(tester);
      expect(_promptPage, findsOneWidget);

      (container.read(lockControllerProvider.notifier) as _LockableLock).lockNow();
      await settleRequests(tester);

      expect(_promptPage, findsNothing);
      expect(sent.error, isA<StepUpCancelledFailure>());
      expect(server.count('POST', _e1), 0);
      expect(container.read(stepUpPromptProvider).isOpen, isFalse);

      // Qulf ochilmaguncha yangi so'rov oynasiz bekor bo'ladi (qulf ekrani ostida PIN sahifasi ochilmaydi).
      final later = send(_e2);
      await settleRequests(tester);
      expect(_promptPage, findsNothing);
      expect(later.error, isA<StepUpCancelledFailure>());
      expect(server.count('POST', _e2), 0);
    });

    testWidgets("sessiya tugadi (telefon tozalandi) — sahifa yopiladi, so'rov ketmaydi", (tester) async {
      await pumpApp(tester);

      final sent = send(_e1);
      await settleRequests(tester);
      expect(_promptPage, findsOneWidget);

      unawaited(core.session.endSession(SessionEndReason.remoteWipe));
      await settleRequests(tester);

      expect(_promptPage, findsNothing);
      expect(sent.error, isA<StepUpCancelledFailure>());
      expect(server.count('POST', _e1), 0);
      expect(container.read(stepUpPromptProvider).isOpen, isFalse);
    });
  });

  testWidgets('ilova yopilganda oyna yadrodan olib tashlanadi', (tester) async {
    await pumpApp(tester);
    expect(core.api.stepUpPrompt, isNotNull);

    await tester.pumpWidget(const SizedBox());

    expect(core.api.stepUpPrompt, isNull);
  });
}
