import 'dart:async';

import 'package:farzandim_teacher/features/attendance/application/class_day_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/correction_controller.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import 'support.dart';

const _mark = '/school/attendance/mark';
const _today = '/school/attendance/classes/c-6b/today';

void main() {
  late RecordingServer server;
  late ProviderContainer container;

  setUp(() {
    server = RecordingServer()
      ..on(
        'GET',
        _today,
        () => (
          status: 200,
          body: classDayJson([
            rowJson('s1', 'Aliyev Ali'),
            rowJson('s2', 'Boboyeva Malika', record: recordJson('s2')),
          ]),
        ),
      );
    container = attendanceContainer(signedInCore(server));
    addTearDown(container.dispose);
  });

  final provider = classDayControllerProvider('c-6b');

  Future<ClassDayController> loaded() async {
    container.listen(provider, (_, _) {});
    await container.read(provider.future);
    return container.read(provider.notifier);
  }

  ClassDayState current() => container.read(provider).requireValue;

  test("ro'yxat: «Kutilmoqda» va «Keldi» guruhlari, sanoq", () async {
    await loaded();

    expect(current().waiting.map((entry) => entry.student.studentId), ['s1']);
    expect(current().arrived.map((entry) => entry.student.studentId), ['s2']);
    expect(current().counts.pending, 1);
    expect(current().enteredByDoor, 1);
  });

  test("optimistik: tugma darhol yangi holatni ko'rsatadi; ikkinchi bosish — busy, so'rov bitta", () async {
    final controller = await loaded();
    final reply = Completer<Reply>();
    server.on('POST', _mark, () => reply.future);

    final pending = controller.mark('s1', AttendanceStatus.absent);
    final second = await controller.mark('s1', AttendanceStatus.late);

    expect(current().entry('s1')!.status, AttendanceStatus.absent);
    expect(current().entry('s1')!.isSaving, isTrue);
    expect(current().counts.absent, 1);
    expect(second, isA<ActionSkipped<AttendanceRecord>>().having((it) => it.reason, 'reason', ActionSkip.busy));

    reply.complete((status: 200, body: recordJson('s1', status: 'ABSENT', source: 'MANUAL', inAt: null)));
    final result = await pending;

    expect(result, isA<ActionDone<AttendanceRecord>>());
    expect(current().entry('s1')!.isSaving, isFalse);
    expect(current().entry('s1')!.student.record!.source, AttendanceSource.manual);
    expect(server.count('POST', _mark), 1);
    expect(server.lastBody('POST', _mark), {'studentId': 's1', 'status': 'ABSENT', 'expectedStatus': null});
  });

  test('409 STATUS_CHANGED: oraliqda karta tegildi — ekranda joriy yozuv, ActionStale', () async {
    final controller = await loaded();
    server.on(
      'POST',
      _mark,
      () => (
        status: 409,
        body: {'statusCode': 409, 'code': 'CONFLICT', 'message': 'STATUS_CHANGED', 'current': recordJson('s1')},
      ),
    );

    final result = await controller.mark('s1', AttendanceStatus.absent);

    expect(
      result,
      isA<ActionStale<AttendanceRecord>>().having((it) => it.current?.status, 'current', AttendanceStatus.present),
    );
    expect(current().entry('s1')!.status, AttendanceStatus.present);
    expect(current().entry('s1')!.isSaving, isFalse);
    expect(current().waiting, isEmpty);
  });

  test('tarmoq / server xatosi — oldingi holatga qaytadi, ActionFailed', () async {
    final controller = await loaded();
    server.on('POST', _mark, () => FakeServer.error(500, 'INTERNAL'));

    final result = await controller.mark('s1', AttendanceStatus.absent);

    expect(result, isA<ActionFailed<AttendanceRecord>>());
    expect(current().entry('s1')!.status, isNull);
    expect(current().entry('s1')!.isSaving, isFalse);
  });

  test("mavjud holatni o'zgartirish — sabab majburiy; sabab bilan expectedStatus = joriy holat", () async {
    final controller = await loaded();
    server.on('POST', _mark, () => (status: 200, body: recordJson('s2', status: 'LATE')));

    final withoutReason = await controller.mark('s2', AttendanceStatus.late, reason: '  ');
    final same = await controller.mark('s2', AttendanceStatus.present, reason: 'x');
    final tooLong = await controller.mark('s2', AttendanceStatus.late, reason: 'a' * 201);
    expect(server.count('POST', _mark), 0);

    final result = await controller.mark('s2', AttendanceStatus.late, reason: ' Avtobus kechikdi ');

    expect((withoutReason as ActionSkipped).reason, ActionSkip.reasonRequired);
    expect((same as ActionSkipped).reason, ActionSkip.unchanged);
    expect((tooLong as ActionSkipped).reason, ActionSkip.reasonTooLong);
    expect(result, isA<ActionDone<AttendanceRecord>>());
    expect(server.lastBody('POST', _mark), {
      'studentId': 's2',
      'status': 'LATE',
      'expectedStatus': 'PRESENT',
      'reason': 'Avtobus kechikdi',
    });
  });

  test("yangilash ketayotgan belgini o'chirmaydi; yangilash xatosi — eski ro'yxat qoladi", () async {
    final controller = await loaded();
    final reply = Completer<Reply>();
    server.on('POST', _mark, () => reply.future);
    final pending = controller.mark('s1', AttendanceStatus.absent);

    final refreshed = await controller.refresh();
    expect(refreshed, isA<ActionDone<Object?>>());
    expect(current().entry('s1')!.status, AttendanceStatus.absent);
    expect(current().entry('s1')!.isSaving, isTrue);

    server.on('GET', _today, () => FakeServer.error(503, 'UNAVAILABLE'));
    expect(await controller.refresh(), isA<ActionFailed<Object?>>());
    expect(current().day.students, hasLength(2));

    reply.complete((status: 200, body: recordJson('s1', status: 'ABSENT', source: 'MANUAL')));
    await pending;
  });

  test("birinchi yuklash xato bo'lsa — yangilash ro'yxatni qo'yadi (ekran xatodan chiqadi)", () async {
    server.on('GET', _today, () => FakeServer.error(503, 'UNAVAILABLE'));
    container.listen(provider, (_, _) {});
    await expectLater(container.read(provider.future), throwsA(isA<ApiFailure>()));
    expect(container.read(provider).hasError, isTrue);

    server.on('GET', _today, () => (status: 200, body: classDayJson([rowJson('s1', 'Aliyev Ali')])));
    final refreshed = await container.read(provider.notifier).refresh();

    expect(refreshed, isA<ActionDone<Object?>>());
    expect(container.read(provider).hasError, isFalse);
    expect(current().waiting.map((entry) => entry.student.studentId), ['s1']);
  });

  group('CorrectionController', () {
    const corrections = '/school/attendance/corrections';

    test('sababsiz — yuborilmaydi; telefon oynasidan tashqarida — ActionOutsideWindow', () async {
      container.listen(correctionControllerProvider, (_, _) {});
      final controller = container.read(correctionControllerProvider.notifier);
      server.on(
        'POST',
        corrections,
        () => (status: 403, body: {'statusCode': 403, 'code': 'FORBIDDEN', 'message': 'MOBILE_DATE_LIMIT'}),
      );

      final empty = await controller.submit(
        studentId: 's1',
        date: '2026-12-08',
        status: AttendanceStatus.excused,
        reason: '',
      );
      final outside = await controller.submit(
        studentId: 's1',
        date: '2026-12-01',
        status: AttendanceStatus.excused,
        reason: "Ma'lumotnoma",
      );

      expect((empty as ActionSkipped).reason, ActionSkip.reasonRequired);
      expect(outside, isA<ActionOutsideWindow<AttendanceRecord>>());
      expect(server.count('POST', corrections), 1);
      expect(container.read(correctionControllerProvider), isFalse);
    });

    test('yuborilayotganda ikkinchi bosish — busy; natija — server yozuvi', () async {
      container.listen(correctionControllerProvider, (_, _) {});
      final controller = container.read(correctionControllerProvider.notifier);
      final reply = Completer<Reply>();
      server.on('POST', corrections, () => reply.future);

      final first = controller.submit(studentId: 's1', date: '2026-12-08', status: AttendanceStatus.late, reason: 'r');
      expect(container.read(correctionControllerProvider), isTrue);
      final second = await controller.submit(
        studentId: 's1',
        date: '2026-12-08',
        status: AttendanceStatus.late,
        reason: 'r',
      );
      reply.complete((status: 200, body: recordJson('s1', status: 'LATE')));

      expect((second as ActionSkipped).reason, ActionSkip.busy);
      expect(await first, isA<ActionDone<AttendanceRecord>>());
      expect(container.read(correctionControllerProvider), isFalse);
    });

    test('server xatosi — ActionFailed', () async {
      container.listen(correctionControllerProvider, (_, _) {});
      server.on('POST', corrections, () => FakeServer.error(403, 'FORBIDDEN'));

      final result = await container
          .read(correctionControllerProvider.notifier)
          .submit(studentId: 's1', date: '2026-12-08', status: AttendanceStatus.late, reason: 'r');

      expect(
        result,
        isA<ActionFailed<AttendanceRecord>>().having((it) => it.failure, 'failure', isA<RequestFailure>()),
      );
    });
  });
}
