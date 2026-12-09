import 'package:farzandim_teacher/features/attendance/data/absence_notice_repository.dart';
import 'package:farzandim_teacher/features/attendance/data/class_attendance_repository.dart';
import 'package:farzandim_teacher/features/attendance/data/conflict_repository.dart';
import 'package:farzandim_teacher/features/attendance/data/early_exit_repository.dart';
import 'package:farzandim_teacher/features/attendance/data/roll_call_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/absence_notice.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_conflict.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/attendance/domain/early_exit.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import 'support.dart';

const _mark = '/school/attendance/mark';
const _corrections = '/school/attendance/corrections';
const _rollCalls = '/school/attendance/roll-calls';
const _earlyExits = '/school/attendance/early-exits';

void main() {
  late RecordingServer server;
  late ParvozCore core;

  setUp(() {
    server = RecordingServer();
    core = signedInCore(server);
  });

  group('ClassAttendanceRepository', () {
    late ClassAttendanceRepository repository;

    setUp(() => repository = ClassAttendanceRepository(core.api));

    test("sinflar — /auth/me dan; kun ro'yxati — «Kutilmoqda» yuqorida (?order=waiting)", () async {
      server
        ..on('GET', '/school/auth/me', () => (status: 200, body: meJson()))
        ..on(
          'GET',
          '/school/attendance/classes/c-6b/today',
          () => (status: 200, body: classDayJson([rowJson('s1', 'Ali')])),
        );

      final classes = await repository.teacherClasses();
      final day = await repository.classDay('c-6b');

      expect(classes.classes.map((item) => item.name), ['6-B', '7-A']);
      expect(day.students.single.name, 'Ali');
      expect(server.last('GET', '/school/attendance/classes/c-6b/today')!.uri.queryParameters, {'order': 'waiting'});
    });

    test('belgilash: expectedStatus doim yuboriladi («Kutilmoqda» — null), Idempotency-Key bilan', () async {
      server.on('POST', _mark, () => (status: 200, body: recordJson('s1', status: 'ABSENT', source: 'MANUAL')));

      final outcome = await repository.mark(studentId: 's1', status: AttendanceStatus.absent, expected: null);

      expect(outcome, isA<MarkApplied>().having((it) => it.record.status, 'status', AttendanceStatus.absent));
      final body = server.lastBody('POST', _mark)!;
      expect(body, {'studentId': 's1', 'status': 'ABSENT', 'expectedStatus': null});
      expect(body.containsKey('expectedStatus'), isTrue);
      expect(server.last('POST', _mark)!.headers['Idempotency-Key'], isA<String>());
    });

    test('409 STATUS_CHANGED — tipli natija va joriy yozuv (umumiy xato emas)', () async {
      server.on(
        'POST',
        _mark,
        () => (
          status: 409,
          body: {
            'statusCode': 409,
            'code': 'CONFLICT',
            'message': 'STATUS_CHANGED',
            'current': recordJson('s1', inAt: '08:05'),
          },
        ),
      );

      final outcome = await repository.mark(
        studentId: 's1',
        status: AttendanceStatus.late,
        expected: AttendanceStatus.absent,
        reason: 'Kechikdi',
      );

      expect(outcome, isA<MarkStatusChanged>().having((it) => it.current?.inAt, 'inAt', '08:05'));
      expect(server.lastBody('POST', _mark)!['reason'], 'Kechikdi');
    });

    test("409 STATUS_CHANGED: hali yozuv yo'q — current null; `current` umuman yo'q — ProtocolFailure", () async {
      server.on(
        'POST',
        _mark,
        () =>
            (status: 409, body: {'statusCode': 409, 'code': 'CONFLICT', 'message': 'STATUS_CHANGED', 'current': null}),
      );
      expect(
        await repository.mark(studentId: 's1', status: AttendanceStatus.absent, expected: AttendanceStatus.present),
        isA<MarkStatusChanged>().having((it) => it.current, 'current', isNull),
      );

      server.on('POST', _mark, () => FakeServer.error(409, 'STATUS_CHANGED'));
      expect(
        () => repository.mark(studentId: 's1', status: AttendanceStatus.absent, expected: null),
        throwsA(isA<ProtocolFailure>()),
      );
    });

    test("boshqa 409 / 403 — o'zgarishsiz ApiFailure bo'lib otiladi", () async {
      server.on('POST', _mark, () => FakeServer.error(403, 'FORBIDDEN'));
      expect(
        () => repository.mark(studentId: 's1', status: AttendanceStatus.absent, expected: null),
        throwsA(isA<RequestFailure>().having((it) => it.statusCode, 'status', 403)),
      );
    });

    test("tuzatish: o'tgan kun — yoziladi; 403 MOBILE_DATE_LIMIT — telefon oynasidan tashqarida", () async {
      server.on('POST', _corrections, () => (status: 200, body: recordJson('s1', status: 'EXCUSED')));
      final applied = await repository.correct(
        studentId: 's1',
        date: '2026-12-08',
        status: AttendanceStatus.excused,
        reason: "Ma'lumotnoma",
      );
      expect(applied, isA<CorrectionApplied>());
      expect(server.lastBody('POST', _corrections), {
        'studentId': 's1',
        'date': '2026-12-08',
        'status': 'EXCUSED',
        'reason': "Ma'lumotnoma",
      });

      server.on(
        'POST',
        _corrections,
        () => (status: 403, body: {'statusCode': 403, 'code': 'FORBIDDEN', 'message': 'MOBILE_DATE_LIMIT'}),
      );
      expect(
        await repository.correct(studentId: 's1', date: '2026-12-01', status: AttendanceStatus.excused, reason: 'x'),
        isA<CorrectionOutsideWindow>(),
      );
    });
  });

  group('RollCallRepository', () {
    late RollCallRepository repository;

    setUp(() => repository = RollCallRepository(core.api));

    test("tasdiqlash — faqat istisnolar yuboriladi, javob — tasdiqlangan yo'qlama", () async {
      server
        ..on('GET', '/school/attendance/roll-calls/current', () => (status: 200, body: boardJson()))
        ..on('POST', _rollCalls, () => (status: 201, body: rollCallJson(status: 'CONFIRMED')));

      final board = await repository.current();
      final confirmed = await repository.confirm('c-6b', {'s2': RollCallOutcome.inClass});

      expect(board.items.single.status, RollCallStatus.open);
      expect(confirmed.isConfirmed, isTrue);
      expect(server.lastBody('POST', _rollCalls), {
        'classId': 'c-6b',
        'marks': [
          {'studentId': 's2', 'mark': 'IN_CLASS'},
        ],
      });
    });

    test("409 ROLLCALL_* — tipli to'siq; boshqa xato — null", () {
      RollCallBlock? blockOf(String code) => rollCallBlockOf(
        RequestFailure(statusCode: 409, code: code, message: 'Roll call window is not open'),
      );
      expect(blockOf('ROLLCALL_OFF'), RollCallBlock.off);
      expect(blockOf('ROLLCALL_NOT_OPEN'), RollCallBlock.notOpen);
      expect(blockOf('ROLLCALL_CLOSED'), RollCallBlock.closed);
      expect(blockOf('ROLLCALL_TAKEN'), RollCallBlock.taken);
      expect(blockOf('CONFLICT'), isNull);
      expect(rollCallBlockOf(const NetworkFailure()), isNull);
    });
  });

  group('EarlyExitRepository', () {
    late EarlyExitRepository repository;

    setUp(() => repository = EarlyExitRepository(core.api));

    test(
      "qaror — qayta tasdiq (PIN / barmoq izi) va X-Step-Up imzosi bilan; javob ro'yxat qatoriga qo'shiladi",
      () async {
        final prompts = <StepUpContext>[];
        core.api.stepUpPrompt = (context) async {
          prompts.add(context);
          return true;
        };
        server
          ..on('GET', _earlyExits, () => (status: 200, body: [earlyExitJson('e1')]))
          ..on(
            'POST',
            '$_earlyExits/e1/decision',
            () => (status: 200, body: earlyExitDecisionJson('e1', status: 'APPROVED')),
          );

        final request = (await repository.today()).single;
        final decided = await repository.decide(request, const EarlyExitDecision.approve());

        expect(decided.status, EarlyExitStatus.approved);
        expect(decided.studentName, 'Karimov Aziz');
        expect(prompts.single.path, '/api$_earlyExits/e1/decision');
        expect(server.last('POST', '$_earlyExits/e1/decision')!.headers['X-Step-Up'], isA<String>());
        expect(server.lastBody('POST', '$_earlyExits/e1/decision'), {'approve': true, 'confirm': true});
      },
    );

    test("xodim tasdiq oynasini yopdi — StepUpCancelledFailure, so'rov serverga ketmaydi", () async {
      core.api.stepUpPrompt = (_) async => false;
      server.on('GET', _earlyExits, () => (status: 200, body: [earlyExitJson('e1')]));
      final request = (await repository.today()).single;

      await expectLater(
        repository.decide(request, const EarlyExitDecision.reject(EarlyExitRejectReason.callSchool)),
        throwsA(isA<StepUpCancelledFailure>()),
      );
      expect(server.count('POST', '$_earlyExits/e1/decision'), 0);
    });
  });

  group('ConflictRepository va AbsenceNoticeRepository', () {
    test("ziddiyat: ro'yxat va hal qilish tanasi", () async {
      final repository = ConflictRepository(core.api);
      server
        ..on('GET', '/school/attendance/conflicts', () => (status: 200, body: [conflictJson('k1')]))
        ..on(
          'POST',
          '/school/attendance/conflicts/k1/resolve',
          () => (status: 200, body: Map.of(conflictJson('k1', status: 'RESOLVED'))..remove('record')),
        );

      final conflict = (await repository.open()).single;
      final resolved = await repository.resolve(conflict, const ConflictResolution.change(AttendanceStatus.excused));

      expect(resolved.isOpen, isFalse);
      expect(server.lastBody('POST', '/school/attendance/conflicts/k1/resolve'), {'status': 'EXCUSED'});
    });

    test("«Sababli»: ro'yxat, rad etish sabab bilan, ma'lumotnoma belgisi (tanasiz)", () async {
      final repository = AbsenceNoticeRepository(core.api);
      const base = '/school/attendance/absence-notices';
      server
        ..on('GET', base, () => (status: 200, body: [noticeJson('n1')]))
        ..on('POST', '$base/n1/decision', () => (status: 200, body: noticeJson('n1', status: 'REJECTED')))
        ..on(
          'POST',
          '$base/n1/certificate',
          () => (status: 200, body: noticeJson('n1', certificateSeenAt: '2026-12-09T03:00:00.000Z')),
        );

      expect((await repository.list()).single.note, contains('2-darsdan'));
      final rejected = await repository.decide('n1', const AbsenceNoticeDecision.reject("Ma'lumotnoma keltiring"));
      final seen = await repository.markCertificateSeen('n1');

      expect(rejected.status, AbsenceNoticeStatus.rejected);
      expect(server.lastBody('POST', '$base/n1/decision'), {
        'approve': false,
        'rejectReason': "Ma'lumotnoma keltiring",
      });
      expect(seen.certificateSeen, isTrue);
    });

    test("ro'yxat o'rniga ob'ekt — ProtocolFailure", () async {
      server.on('GET', '/school/attendance/absence-notices', () => (status: 200, body: {'items': <Object>[]}));
      await expectLater(AbsenceNoticeRepository(core.api).list(), throwsA(isA<ProtocolFailure>()));
    });
  });
}
