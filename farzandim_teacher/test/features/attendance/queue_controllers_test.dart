import 'dart:async';

import 'package:farzandim_teacher/features/attendance/application/absence_notices_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/conflicts_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/early_exits_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/guarded_list.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/domain/absence_notice.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_conflict.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/early_exit.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import 'support.dart';

const _earlyExits = '/school/attendance/early-exits';
const _conflicts = '/school/attendance/conflicts';
const _notices = '/school/attendance/absence-notices';

Reply _alreadyDecided(String message) =>
    (status: 409, body: {'statusCode': 409, 'code': 'CONFLICT', 'message': message});

void main() {
  late RecordingServer server;
  late ParvozCore core;
  late ProviderContainer container;

  setUp(() {
    server = RecordingServer();
    core = signedInCore(server);
    container = attendanceContainer(core);
    addTearDown(container.dispose);
  });

  group('EarlyExitsController', () {
    late int prompts;

    setUp(() {
      prompts = 0;
      core.api.stepUpPrompt = (_) async {
        prompts++;
        return true;
      };
      server
        ..on(
          'GET',
          _earlyExits,
          () => (
            status: 200,
            body: [
              earlyExitJson('e1'),
              earlyExitJson('e2', time: '10:30'),
            ],
          ),
        )
        ..on(
          'POST',
          '$_earlyExits/e1/decision',
          () => (status: 200, body: earlyExitDecisionJson('e1', status: 'APPROVED')),
        );
    });

    Future<EarlyExitsController> loaded() async {
      container.listen(earlyExitsControllerProvider, (_, _) {});
      await container.read(earlyExitsControllerProvider.future);
      return container.read(earlyExitsControllerProvider.notifier);
    }

    GuardedList<EarlyExit> list() => container.read(earlyExitsControllerProvider).requireValue;

    test(
      '«Qaror kutmoqda» — eng yaqin ketish vaqti birinchi; tasdiq — qayta tasdiq bilan, yozuv almashtiriladi',
      () async {
        final controller = await loaded();
        expect(list().pending.map((item) => item.id), ['e2', 'e1']);

        final result = await controller.decide('e1', const EarlyExitDecision.approve());

        expect(result, isA<ActionDone<EarlyExit>>());
        expect(prompts, 1);
        expect(list().pending.map((item) => item.id), ['e2']);
        expect(list().decided.single.studentName, 'Karimov Aziz');
        expect(list().approvedFor('c-6b'), hasLength(1));
        expect(list().isBusy('e1'), isFalse);
      },
    );

    test(
      "PIN / barmoq izi oynasi yopildi — ActionCancelled (xato emas), so'rov ketmaydi, so'rov kutishda qoladi",
      () async {
        core.api.stepUpPrompt = (_) async => false;
        final controller = await loaded();

        final result = await controller.decide('e1', const EarlyExitDecision.reject(EarlyExitRejectReason.callSchool));

        expect(result, isA<ActionCancelled<EarlyExit>>());
        expect(server.count('POST', '$_earlyExits/e1/decision'), 0);
        expect(list().pending, hasLength(2));
        expect(list().isBusy('e1'), isFalse);
      },
    );

    test("409 — panelda hal qilingan: ro'yxat yangilanadi, ActionStale da joriy yozuv", () async {
      final controller = await loaded();
      server
        ..on('POST', '$_earlyExits/e1/decision', () => _alreadyDecided('APPROVED'))
        ..on('GET', _earlyExits, () => (status: 200, body: [earlyExitJson('e1', status: 'APPROVED')]));

      final result = await controller.decide('e1', const EarlyExitDecision.approve());

      expect(
        result,
        isA<ActionStale<EarlyExit>>().having((it) => it.current?.status, 'status', EarlyExitStatus.approved),
      );
      expect(list().items, hasLength(1));
      expect(server.count('GET', _earlyExits), 2);
    });

    test(
      "so'rov ketayotganda ikkinchi bosish — busy; hal qilingan so'rovga — unchanged; ro'yxatda yo'q — notFound",
      () async {
        final controller = await loaded();
        final reply = Completer<Reply>();
        server.on('POST', '$_earlyExits/e1/decision', () => reply.future);

        final first = controller.decide('e1', const EarlyExitDecision.approve());
        await pumpEventQueue();
        expect(list().isBusy('e1'), isTrue);
        final second = await controller.decide('e1', const EarlyExitDecision.approve());
        reply.complete((status: 200, body: earlyExitDecisionJson('e1', status: 'APPROVED')));
        await first;
        final third = await controller.decide('e1', const EarlyExitDecision.approve());
        final missing = await controller.decide('nope', const EarlyExitDecision.approve());

        expect((second as ActionSkipped).reason, ActionSkip.busy);
        expect((third as ActionSkipped).reason, ActionSkip.unchanged);
        expect((missing as ActionSkipped).reason, ActionSkip.notFound);
        expect(server.count('POST', '$_earlyExits/e1/decision'), 1);
      },
    );

    test("server xatosi — ActionFailed, yozuv o'zgarmaydi", () async {
      final controller = await loaded();
      server.on('POST', '$_earlyExits/e1/decision', () => FakeServer.error(500, 'INTERNAL'));

      final result = await controller.decide('e1', const EarlyExitDecision.approve());

      expect(result, isA<ActionFailed<EarlyExit>>());
      expect(list().pending, hasLength(2));
    });
  });

  group('ConflictsController', () {
    Future<ConflictsController> loaded() async {
      container.listen(conflictsControllerProvider, (_, _) {});
      await container.read(conflictsControllerProvider.future);
      return container.read(conflictsControllerProvider.notifier);
    }

    test("«Topildi — maktabda» — hal qilingani ro'yxatdan chiqadi", () async {
      server
        ..on('GET', _conflicts, () => (status: 200, body: [conflictJson('k1'), conflictJson('k2')]))
        ..on(
          'POST',
          '$_conflicts/k1/resolve',
          () => (status: 200, body: Map.of(conflictJson('k1', status: 'RESOLVED'))..remove('record')),
        );
      final controller = await loaded();

      final result = await controller.resolve('k1', const ConflictResolution.keep());

      expect(result, isA<ActionDone<AttendanceConflict>>());
      expect(server.lastBody('POST', '$_conflicts/k1/resolve'), isEmpty);
      expect(container.read(conflictsControllerProvider).requireValue.items.map((item) => item.id), ['k2']);
    });

    test("409 — boshqa joyda hal qilingan: ro'yxat yangilanadi, ActionStale (joriy yozuv yo'q)", () async {
      server
        ..on('GET', _conflicts, () => (status: 200, body: [conflictJson('k1')]))
        ..on('POST', '$_conflicts/k1/resolve', () => _alreadyDecided('RESOLVED'));
      final controller = await loaded();
      server.on('GET', _conflicts, () => (status: 200, body: <Object?>[]));

      final result = await controller.resolve(
        'k1',
        const ConflictResolution.change(AttendanceStatus.leftEarly, reason: 'Erta ketdi'),
      );

      expect(result, isA<ActionStale<AttendanceConflict>>().having((it) => it.current, 'current', isNull));
      expect(server.lastBody('POST', '$_conflicts/k1/resolve'), {'status': 'LEFT_EARLY', 'reason': 'Erta ketdi'});
      expect(container.read(conflictsControllerProvider).requireValue.items, isEmpty);
    });
  });

  group('AbsenceNoticesController', () {
    setUp(() {
      server
        ..on(
          'GET',
          _notices,
          () => (
            status: 200,
            body: [
              noticeJson('n1'),
              noticeJson('n2', status: 'CONFIRMED'),
            ],
          ),
        )
        ..on('POST', '$_notices/n1/decision', () => (status: 200, body: noticeJson('n1', status: 'REJECTED')))
        ..on(
          'POST',
          '$_notices/n1/certificate',
          () => (status: 200, body: noticeJson('n1', certificateSeenAt: '2026-12-09T03:00:00.000Z')),
        );
    });

    Future<AbsenceNoticesController> loaded() async {
      container.listen(absenceNoticesControllerProvider, (_, _) {});
      await container.read(absenceNoticesControllerProvider.future);
      return container.read(absenceNoticesControllerProvider.notifier);
    }

    test("rad etish sababsiz yoki juda uzun — so'rov ketmaydi", () async {
      final controller = await loaded();

      final empty = await controller.decide('n1', const AbsenceNoticeDecision.reject('   '));
      final tooLong = await controller.decide('n1', AbsenceNoticeDecision.reject('a' * 201));

      expect((empty as ActionSkipped).reason, ActionSkip.reasonRequired);
      expect((tooLong as ActionSkipped).reason, ActionSkip.reasonTooLong);
      expect(server.count('POST', '$_notices/n1/decision'), 0);
    });

    test('rad etish sabab bilan — ariza almashtiriladi; qaror qilinganga qayta — unchanged', () async {
      final controller = await loaded();
      final list = container.read(absenceNoticesControllerProvider).requireValue;
      expect(list.pending.map((item) => item.id), ['n1']);
      expect(list.activeFor('stu-n1', '2026-12-09')?.id, 'n1');

      final result = await controller.decide('n1', const AbsenceNoticeDecision.reject("Ma'lumotnoma keltiring"));
      final again = await controller.decide('n1', const AbsenceNoticeDecision.approve());
      final decided = await controller.decide('n2', const AbsenceNoticeDecision.approve());

      expect(result, isA<ActionDone<AbsenceNotice>>());
      expect(container.read(absenceNoticesControllerProvider).requireValue.pending, isEmpty);
      expect((again as ActionSkipped).reason, ActionSkip.unchanged);
      expect((decided as ActionSkipped).reason, ActionSkip.unchanged);
      expect(server.count('POST', '$_notices/n1/decision'), 1);
    });

    test("«Ma'lumotnoma ko'rildi» — bir marta; qayta bosish — unchanged", () async {
      final controller = await loaded();

      final seen = await controller.markCertificateSeen('n1');
      final again = await controller.markCertificateSeen('n1');

      expect(seen, isA<ActionDone<AbsenceNotice>>().having((it) => it.value.certificateSeen, 'seen', isTrue));
      expect((again as ActionSkipped).reason, ActionSkip.unchanged);
      expect(server.count('POST', '$_notices/n1/certificate'), 1);
      expect(server.lastBody('POST', '$_notices/n1/certificate'), isNull);
    });

    test("409 — boshqa joyda qaror qilingan: ro'yxat yangilanadi, ActionStale da joriy ariza", () async {
      final controller = await loaded();
      server
        ..on('POST', '$_notices/n1/decision', () => _alreadyDecided('CONFIRMED'))
        ..on('GET', _notices, () => (status: 200, body: [noticeJson('n1', status: 'CONFIRMED')]));

      final result = await controller.decide('n1', const AbsenceNoticeDecision.approve());

      expect(
        result,
        isA<ActionStale<AbsenceNotice>>().having((it) => it.current?.status, 'status', AbsenceNoticeStatus.confirmed),
      );
      expect(server.lastBody('POST', '$_notices/n1/decision'), {'approve': true});
    });
  });
}
