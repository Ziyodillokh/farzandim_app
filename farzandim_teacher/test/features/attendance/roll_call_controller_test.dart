import 'package:farzandim_teacher/features/attendance/application/roll_call_controller.dart';
import 'package:farzandim_teacher/features/attendance/data/roll_call_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import 'support.dart';

const _current = '/school/attendance/roll-calls/current';
const _confirm = '/school/attendance/roll-calls';

void main() {
  late RecordingServer server;
  late FakeTimers timers;
  late DateTime now;
  late ProviderContainer container;

  final provider = rollCallControllerProvider('c-6b');

  setUp(() {
    now = testNow;
    timers = FakeTimers();
    server = RecordingServer()..on('GET', _current, () => (status: 200, body: boardJson()));
    container = attendanceContainer(signedInCore(server), timers: timers, now: () => now);
    addTearDown(container.dispose);
  });

  Future<RollCallController> loaded() async {
    container.listen(provider, (_, _) {});
    await container.read(provider.future);
    return container.read(provider.notifier);
  }

  RollCallState current() => container.read(provider).requireValue;

  /// 10 soniya o'tdi: taymer ishga tushadi va so'rov tugaguncha kutiladi.
  Future<void> undoWindowElapses() async {
    now = now.add(rollCallUndoDelay);
    timers.fireAll();
    await pumpEventQueue();
  }

  test('holat: standart natijalar eshikdan, «Tasdiqlash · 1 kelmadi», «17 daq qoldi»', () async {
    await loaded();

    expect(current().phase, RollCallPhase.editing);
    expect(current().summary!.absent, 1);
    expect(current().summary!.enteredCount, 1);
    expect(current().summary!.excused, 1);
    expect(current().rollCall!.minutesLeft(now), 17);
  });

  test('belgi: faqat ruxsat etilgani; standartga qaytarish istisnoni olib tashlaydi', () async {
    final controller = await loaded();

    expect(controller.setMark('s3', RollCallOutcome.inClass), isFalse, reason: '«Sababli» — qulf');
    expect(controller.setMark('s1', RollCallOutcome.late), isFalse, reason: "kirgan — Darsda / Darsda yo'q");
    expect(controller.setMark('nobody', RollCallOutcome.absent), isFalse);

    expect(controller.setMark('s2', RollCallOutcome.inClass), isTrue);
    expect(controller.setMark('s1', RollCallOutcome.notInClass), isTrue);
    expect(current().marks, {'s2': RollCallOutcome.inClass, 's1': RollCallOutcome.notInClass});
    expect(current().summary!.absent, 0);
    expect(current().summary!.noCardInClass, 1);

    expect(controller.setMark('s2', RollCallOutcome.absent), isTrue);
    expect(current().marks, {'s1': RollCallOutcome.notInClass});
  });

  test("tasdiqlash 10 s oynani boshlaydi, so'rov ketmaydi; ikkinchi bosish va belgi — e'tiborsiz", () async {
    final controller = await loaded();
    controller.setMark('s2', RollCallOutcome.late);

    expect(controller.confirm(), isTrue);
    expect(controller.confirm(), isFalse);
    expect(controller.setMark('s2', RollCallOutcome.inClass), isFalse);

    expect(current().phase, RollCallPhase.undoWindow);
    expect(timers.active.single.duration, rollCallUndoDelay);
    expect(current().undoSecondsLeft(now), 10);
    now = now.add(const Duration(milliseconds: 3500));
    expect(current().undoSecondsLeft(now), 7);
    await pumpEventQueue();
    expect(server.count('POST', _confirm), 0);
  });

  test("«Bekor qilish» — taymer to'xtaydi, belgilar saqlanadi, hech narsa yuborilmaydi", () async {
    final controller = await loaded();
    controller
      ..setMark('s2', RollCallOutcome.late)
      ..confirm();

    expect(controller.undo(), isTrue);
    expect(controller.undo(), isFalse);

    expect(current().phase, RollCallPhase.editing);
    expect(current().marks, {'s2': RollCallOutcome.late});
    expect(timers.active, isEmpty);
    await undoWindowElapses();
    expect(server.count('POST', _confirm), 0);
  });

  test("10 s dan keyin faqat istisnolar yuboriladi; natija — serverning tasdiqlangan yo'qlamasi", () async {
    final controller = await loaded();
    server.on(
      'POST',
      _confirm,
      () => (
        status: 201,
        body: rollCallJson(
          status: 'CONFIRMED',
          students: [
            rollStudentJson('s1'),
            rollStudentJson('s2', entered: false, outcome: 'IN_CLASS'),
            rollStudentJson('s3', entered: false, recordStatus: 'EXCUSED', outcome: 'EXCUSED'),
          ],
        ),
      ),
    );
    controller
      ..setMark('s2', RollCallOutcome.inClass)
      ..confirm();

    await undoWindowElapses();

    expect(server.count('POST', _confirm), 1);
    expect(server.lastBody('POST', _confirm), {
      'classId': 'c-6b',
      'marks': [
        {'studentId': 's2', 'mark': 'IN_CLASS'},
      ],
    });
    expect(current().phase, RollCallPhase.sent);
    expect(current().marks, isEmpty);
    expect(current().summary!.noCardInClass, 1);
    expect(controller.undo(), isFalse);
    expect(controller.confirm(), isFalse);
  });

  test('409 ROLLCALL_CLOSED — blocked(closed), xato bilan', () async {
    final controller = await loaded();
    server.on(
      'POST',
      _confirm,
      () => (status: 409, body: {'statusCode': 409, 'code': 'ROLLCALL_CLOSED', 'message': 'Roll call window closed'}),
    );
    controller.confirm();

    await undoWindowElapses();

    expect(current().phase, RollCallPhase.blocked);
    expect(current().block, RollCallBlock.closed);
    expect(current().failure, isA<RequestFailure>());
  });

  test("409 ROLLCALL_TAKEN — ro'yxat qayta o'qiladi: tasdiqlangan (javobi yo'qolgan oldingi yuborish)", () async {
    final controller = await loaded();
    server.on(
      'POST',
      _confirm,
      () => (status: 409, body: {'statusCode': 409, 'code': 'ROLLCALL_TAKEN', 'message': 'Roll call already taken'}),
    );
    controller.confirm();
    server.on('GET', _current, () => (status: 200, body: boardJson(items: [rollCallJson(status: 'CONFIRMED')])));

    await undoWindowElapses();

    expect(current().phase, RollCallPhase.sent);
    expect(current().rollCall!.isConfirmed, isTrue);
    expect(current().failure, isA<RequestFailure>());
    expect(server.count('GET', _current), 2);
  });

  test('tarmoq xatosi — tahrirga qaytadi (belgilar saqlanadi), qayta tasdiqlash mumkin', () async {
    final controller = await loaded();
    server.on('POST', _confirm, () => (status: 503, body: {'statusCode': 503, 'code': 'UNAVAILABLE'}));
    controller
      ..setMark('s2', RollCallOutcome.late)
      ..confirm();

    await undoWindowElapses();

    expect(current().phase, RollCallPhase.editing);
    expect(current().marks, {'s2': RollCallOutcome.late});
    expect(current().failure, isNotNull);
    expect(controller.confirm(), isTrue);
    expect(current().failure, isNull);
  });

  test("400 (oraliqda o'quvchi eshikdan kirdi) — ro'yxat qayta o'qiladi, endi mos bo'lmagan belgi olinadi", () async {
    final controller = await loaded();
    // roll-call.service.ts `resolveOutcomes` → `invalid('marks: <id>')`.
    server.on(
      'POST',
      _confirm,
      () => (status: 400, body: {'statusCode': 400, 'code': 'VALIDATION', 'message': 'marks: s2'}),
    );
    controller
      ..setMark('s2', RollCallOutcome.late)
      ..confirm();
    server.on(
      'GET',
      _current,
      () => (
        status: 200,
        body: boardJson(
          items: [
            rollCallJson(students: [rollStudentJson('s1'), rollStudentJson('s2')]),
          ],
        ),
      ),
    );

    await undoWindowElapses();

    expect(current().phase, RollCallPhase.editing);
    expect(current().marks, isEmpty);
    expect(current().failure, isA<ValidationFailure>());
  });

  test("403 rollCall.taker (oraliqda o'rinbosar tayinlandi) — ro'yxat qayta o'qiladi: blocked(missing)", () async {
    final controller = await loaded();
    // roll-call.service.ts `confirm` → `forbidden('rollCall.taker')`.
    server.on(
      'POST',
      _confirm,
      () => (status: 403, body: {'statusCode': 403, 'code': 'FORBIDDEN', 'message': 'rollCall.taker'}),
    );
    controller.confirm();
    server.on('GET', _current, () => (status: 200, body: boardJson(items: [])));

    await undoWindowElapses();

    expect(server.count('GET', _current), 2);
    expect(current().phase, RollCallPhase.blocked);
    expect(current().block, RollCallBlock.missing);
    expect(controller.confirm(), isFalse, reason: 'qayta tasdiqlash baribir rad etilardi');
  });

  test("404 (sinfda bugun 1-dars topilmadi) — ro'yxat qayta o'qiladi", () async {
    final controller = await loaded();
    server.on('POST', _confirm, () => (status: 404, body: {'statusCode': 404, 'code': 'NOT_FOUND', 'message': 'c-6b'}));
    controller.confirm();
    server.on('GET', _current, () => (status: 200, body: boardJson(items: [])));

    await undoWindowElapses();

    expect(current().block, RollCallBlock.missing);
  });

  test("boshqa 403 (masalan ruxsat yo'q) — qayta o'qilmaydi, tahrirga qaytadi", () async {
    final controller = await loaded();
    server.on('POST', _confirm, () => (status: 403, body: {'statusCode': 403, 'code': 'FORBIDDEN', 'message': 'x'}));
    controller.confirm();

    await undoWindowElapses();

    expect(server.count('GET', _current), 1);
    expect(current().phase, RollCallPhase.editing);
    expect(current().failure, isA<RequestFailure>());
  });

  test("oyna davomida ekran yopilsa ham yo'qlama yuboriladi (keepAlive), keyin provayder bo'shatiladi", () async {
    final subscription = container.listen(provider, (_, _) {});
    await container.read(provider.future);
    server.on('POST', _confirm, () => (status: 201, body: rollCallJson(status: 'CONFIRMED')));
    container.read(provider.notifier).confirm();

    subscription.close();
    await pumpEventQueue();
    expect(container.exists(provider), isTrue);

    await undoWindowElapses();

    expect(server.count('POST', _confirm), 1);
    await pumpEventQueue();
    expect(container.exists(provider), isFalse);
  });

  test("ilova yopilsa (konteyner) oynadagi yo'qlama yuborilmaydi — server U40 bo'yicha o'zi yuboradi", () async {
    await loaded();
    container.read(provider.notifier).confirm();

    container.dispose();

    expect(timers.active, isEmpty);
    expect(server.count('POST', _confirm), 0);
  });

  test("AUTO rejim — blocked(off); sinf ro'yxatda yo'q — blocked(missing); yangilash mumkin", () async {
    server.on('GET', _current, () => (status: 200, body: boardJson(mode: 'AUTO', items: [])));
    final controller = await loaded();
    expect(current().block, RollCallBlock.off);
    expect(controller.confirm(), isFalse);

    server.on('GET', _current, () => (status: 200, body: boardJson(mode: 'SHADOW', items: [])));
    expect(await controller.refresh(), isNull);
    expect(current().block, RollCallBlock.missing);
    expect(current().isShadow, isTrue);

    server.on('GET', _current, () => (status: 200, body: boardJson(mode: 'SHADOW')));
    await controller.refresh();
    expect(current().phase, RollCallPhase.editing);
  });
}
