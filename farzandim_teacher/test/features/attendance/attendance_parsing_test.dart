import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:farzandim_teacher/features/attendance/domain/absence_notice.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_conflict.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/attendance/domain/early_exit.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:farzandim_teacher/features/attendance/domain/teacher_class.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import 'support.dart';

Matcher get _protocol => throwsA(isA<ProtocolFailure>());

void main() {
  group('server enum nomlari', () {
    test("camelCase ↔ SCREAMING_SNAKE, noma'lum — null", () {
      expect(AttendanceStatus.leftEarly.wire, 'LEFT_EARLY');
      expect(RollCallOutcome.notInClass.wire, 'NOT_IN_CLASS');
      expect(AbsenceMode.rollcall.wire, 'ROLLCALL');
      expect(EarlyExitRejectReason.pickupUnverified.wire, 'PICKUP_UNVERIFIED');
      expect(NoticeHistoryKind.certificateSeen.wire, 'CERTIFICATE_SEEN');
      expect(enumFromWire(AttendanceStatus.values, 'EXCUSED'), AttendanceStatus.excused);
      expect(enumFromWire(AttendanceStatus.values, 'GONE'), isNull);
      expect(enumFromWire(AttendanceStatus.values, 3), isNull);
    });
  });

  group('AttendanceRecord', () {
    test("yozuv va tuzatishlar (fan o'qituvchisida — sababsiz)", () {
      final record = AttendanceRecord.fromJson(
        recordJson(
          's1',
          status: 'LEFT_EARLY',
          corrections: [
            {'at': '2026-12-09T05:00:00.000Z', 'from': 'PRESENT', 'to': 'LEFT_EARLY'},
          ],
        ),
      );
      expect(record.status, AttendanceStatus.leftEarly);
      expect(record.source, AttendanceSource.card);
      expect(record.enteredByDoor, isTrue);
      expect(record.inAt, '07:48');
      expect(record.corrections.single.reason, isNull);
      expect(record.corrections.single.to, AttendanceStatus.leftEarly);
    });

    test("noma'lum manba — `other` (ro'yxat ochiladi); noma'lum holat — ProtocolFailure", () {
      expect(AttendanceRecord.fromJson({...recordJson('s1'), 'source': 'NFC'}).source, AttendanceSource.other);
      expect(() => AttendanceRecord.fromJson({...recordJson('s1'), 'status': 'GONE'}), _protocol);
      expect(() => AttendanceRecord.fromJson({...recordJson('s1'), 'source': null}), _protocol);
    });

    test("buzilgan maydonlar — ProtocolFailure (jim o'tkazilmaydi)", () {
      expect(() => AttendanceRecord.fromJson({...recordJson('s1'), 'date': '09.12.2026'}), _protocol);
      expect(() => AttendanceRecord.fromJson({...recordJson('s1'), 'inAt': '7:48'}), _protocol);
      expect(() => AttendanceRecord.fromJson({...recordJson('s1'), 'parentNotified': 'yes'}), _protocol);
      expect(() => AttendanceRecord.fromJson({...recordJson('s1'), 'corrections': null}), _protocol);
      expect(
        () => AttendanceRecord.fromJson({
          ...recordJson('s1'),
          'corrections': const [
            {'at': 'kecha', 'from': 'ABSENT', 'to': 'PRESENT'},
          ],
        }),
        _protocol,
      );
    });
  });

  group('ClassDay va DayCounts', () {
    test("ro'yxat, hisoblagichlar va «Kutilmoqda»", () {
      final day = ClassDay.fromJson(
        classDayJson([
          rowJson('s1', 'Aliyev Vali'),
          rowJson('s2', 'Boboyev Otabek', record: recordJson('s2')),
          rowJson(
            's3',
            'Karimova Aziza',
            record: recordJson('s3', status: 'LATE', source: 'MANUAL'),
          ),
          rowJson(
            's4',
            'Rahimov Diyor',
            record: recordJson('s4', status: 'ABSENT', source: 'SYSTEM', inAt: null),
          ),
        ]),
      );
      expect(day.isSchoolDay, isTrue);
      expect(day.students.first.record, isNull);
      final counts = DayCounts.of(day.students.map((student) => student.record?.status));
      expect(
        (counts.present, counts.late, counts.absent, counts.pending, counts.came, counts.total),
        (1, 1, 1, 1, 2, 4),
      );
      final updated = day.withRecord('s1', AttendanceRecord.fromJson(recordJson('s1')));
      expect(updated.student('s1')?.record?.status, AttendanceStatus.present);
      expect(day.student('s1')?.record, isNull, reason: "asl nusxa o'zgarmaydi");
    });

    test('buzilgan kun — ProtocolFailure', () {
      expect(() => ClassDay.fromJson({...classDayJson([]), 'rows': 'x'}), _protocol);
      expect(() => ClassDay.fromJson({...classDayJson([]), 'schoolDay': null}), _protocol);
      expect(() => ClassDay.fromJson(classDayJson([rowJson('', 'Ism')])), _protocol);
      expect(
        () => ClassDay.fromJson(
          classDayJson([
            rowJson('s1', 'Ism', record: {'id': 'x'}),
          ]),
        ),
        _protocol,
      );
    });
  });

  group('TeacherClasses (/auth/me)', () {
    test("sinflar, qalpoqlar va rahbarlikka bog'liq ruxsatlar", () {
      final classes = TeacherClasses.fromMe(meJson());
      final homeroom = classes.byId('c-6b')!;
      final teaching = classes.byId('c-7a')!;
      expect(homeroom.isHomeroom && homeroom.isTeaching, isTrue);
      expect(teaching.isHomeroom, isFalse);
      expect(classes.canViewAttendance, isTrue);
      expect(classes.canMark(homeroom), isTrue);
      expect(classes.canMark(teaching), isFalse, reason: "fan o'qituvchisi belgilamaydi");
      expect(classes.canDecideEarlyExits(teaching), isFalse);
      expect(classes.hasCorrections, isTrue);
    });

    test("rahbar sessiyasi (admin) — butun maktabda; noma'lum qalpoq e'tiborsiz", () {
      final me = {
        ...meJson(),
        'shells': ['TEACHER', 'LEADER'],
        'classes': [
          {
            'id': 'c-7a',
            'name': '7-A',
            'hats': ['TEACHER', 'MENTOR'],
            'subjects': <String>[],
          },
        ],
      };
      final classes = TeacherClasses.fromMe(me);
      expect(classes.isLeader, isTrue);
      expect(classes.classes.single.hats, {ClassHat.teacher});
      expect(classes.canMark(classes.classes.single), isTrue);
    });

    test('buzilgan /me — ProtocolFailure', () {
      expect(() => TeacherClasses.fromMe({...meJson(), 'classes': null}), _protocol);
      expect(() => TeacherClasses.fromMe({...meJson(), 'permissions': 'all'}), _protocol);
      expect(
        () => TeacherClasses.fromMe({
          ...meJson(),
          'classes': const [
            {'id': 'c', 'name': '6-B', 'hats': 'HOMEROOM', 'subjects': <String>[]},
          ],
        }),
        _protocol,
      );
    });
  });

  group('RollCall', () {
    test("ochiq yo'qlama: bo'limlar, ruxsat etilgan belgilar, oyna", () {
      final board = RollCallBoard.fromJson(boardJson());
      final rollCall = board.itemFor('c-6b')!;
      expect(board.mode, AbsenceMode.rollcall);
      expect(board.open, [rollCall]);
      expect(rollCall.id, isNull);
      expect(rollCall.entered.map((student) => student.id), ['s1']);
      expect(rollCall.notEntered.map((student) => student.id), ['s2', 's3']);
      expect(rollCall.student('s1')!.allowedMarks, [RollCallOutcome.inClass, RollCallOutcome.notInClass]);
      expect(rollCall.student('s2')!.allowedMarks, [
        RollCallOutcome.inClass,
        RollCallOutcome.late,
        RollCallOutcome.absent,
      ]);
      expect(rollCall.student('s3')!.allowedMarks, isEmpty);
      // 08:33 (Toshkent) → 08:50 gacha 17 daqiqa.
      expect(rollCall.minutesLeft(testNow), 17);
      expect(rollCall.minutesLeft(testNow.add(const Duration(seconds: 20))), 17);
      expect(rollCall.minutesLeft(testNow.add(const Duration(hours: 1))), 0);
    });

    test("yig'ma: «N kelmadi», karta tegilmagan «Darsda», sababli", () {
      final rollCall = RollCall.fromJson(rollCallJson());
      final summary = RollCallSummary.of(
        rollCall,
        (student) => student.id == 's2' ? RollCallOutcome.inClass : student.outcome,
      );
      expect(
        (summary.absent, summary.inClass, summary.excused, summary.noCardInClass, summary.enteredCount),
        (0, 2, 1, 1, 1),
      );
      expect(summary.notEnteredCount, 2);
    });

    test("eshik ma'lumoti yo'q — «karta tegilmagan» hisoblanmaydi", () {
      final rollCall = RollCall.fromJson(
        rollCallJson(doorData: false, students: [rollStudentJson('s1', entered: false, outcome: 'IN_CLASS')]),
      );
      expect(RollCallSummary.of(rollCall, (student) => student.outcome).noCardInClass, 0);
    });

    test('buzilgan javob — ProtocolFailure', () {
      expect(() => RollCallBoard.fromJson({...boardJson(), 'absenceMode': 'MANUAL'}), _protocol);
      expect(() => RollCall.fromJson({...rollCallJson(), 'closesAt': '8:50'}), _protocol);
      expect(() => RollCall.fromJson({...rollCallJson(), 'periodNo': '1'}), _protocol);
      expect(
        () => RollCall.fromJson(rollCallJson(students: [rollStudentJson('s1', outcome: 'MAYBE')])),
        _protocol,
      );
    });
  });

  group('EarlyExit', () {
    test("ro'yxat qatori va qaror javobi (ismsiz) birlashadi", () {
      final request = EarlyExit.fromJson(earlyExitJson('e1'));
      expect(request.isPending, isTrue);
      expect(request.minutesUntilLeave(DateTime.utc(2026, 12, 9, 6, 15)), 45);
      final decided = request.withDecision(
        earlyExitDecisionJson('e1', status: 'REJECTED', rejectReason: 'CALL_SCHOOL'),
      );
      expect(decided.status, EarlyExitStatus.rejected);
      expect(decided.rejectReason, EarlyExitRejectReason.callSchool);
      expect(decided.studentName, 'Karimov Aziz');
      expect(() => request.withDecision(earlyExitDecisionJson('e2', status: 'APPROVED')), _protocol);
    });

    test('qaror tanasi: tasdiq va tayyor sabab bilan rad etish', () {
      expect(const EarlyExitDecision.approve().toJson(), {'approve': true, 'confirm': true});
      expect(const EarlyExitDecision.reject(EarlyExitRejectReason.importantLesson).toJson(), {
        'approve': false,
        'confirm': true,
        'rejectReason': 'IMPORTANT_LESSON',
      });
    });

    test('buzilgan javob — ProtocolFailure', () {
      expect(() => EarlyExit.fromJson({...earlyExitJson('e1'), 'time': 'tushda'}), _protocol);
      expect(() => EarlyExit.fromJson({...earlyExitJson('e1'), 'rejectReason': 'NOPE'}), _protocol);
      expect(() => EarlyExit.fromJson({...earlyExitJson('e1'), 'studentName': null}), _protocol);
    });
  });

  group('AttendanceConflict', () {
    test('qator, hal qilish javobi va tana', () {
      final conflict = AttendanceConflict.fromJson(conflictJson('k1'));
      expect(conflict.kind, ConflictKind.notInClass);
      expect(conflict.record?.inAt, '07:52');
      final resolved = conflict.withResolution(Map.of(conflictJson('k1', status: 'RESOLVED'))..remove('studentName'));
      expect(resolved.isOpen, isFalse);
      expect(resolved.resolution, ConflictResolutionKind.confirmed);
      expect(resolved.studentName, 'Yusupov Kamron');
      expect(const ConflictResolution.keep().toJson(), isEmpty);
      expect(const ConflictResolution.change(AttendanceStatus.leftEarly, reason: '  ').toJson(), {
        'status': 'LEFT_EARLY',
      });
    });

    test('buzilgan javob — ProtocolFailure', () {
      expect(() => AttendanceConflict.fromJson({...conflictJson('k1'), 'kind': 'GHOST'}), _protocol);
      expect(() => AttendanceConflict.fromJson({...conflictJson('k1'), 'record': "yo'q"}), _protocol);
    });
  });

  group('AbsenceNotice', () {
    test('ariza, tarix va qamrov', () {
      final notice = AbsenceNotice.fromJson(
        noticeJson('n1', status: 'CONFIRMED', fromDate: '2026-12-08', toDate: '2026-12-10'),
      );
      expect(notice.reason, AbsenceNoticeReason.illness);
      expect(notice.isActive, isTrue);
      expect(notice.isSingleDay, isFalse);
      expect(notice.covers('2026-12-09'), isTrue);
      expect(notice.covers('2026-12-11'), isFalse);
      expect(notice.history.map((entry) => (entry.kind, entry.by)), [
        (NoticeHistoryKind.submitted, NoticeActor.parent),
        (NoticeHistoryKind.confirmed, NoticeActor.homeroom),
      ]);
      expect(const AbsenceNoticeDecision.reject(" Hujjat yo'q ").toJson(), {
        'approve': false,
        'rejectReason': "Hujjat yo'q",
      });
    });

    test('buzilgan javob — ProtocolFailure', () {
      expect(() => AbsenceNotice.fromJson({...noticeJson('n1'), 'reason': 'HOLIDAY'}), _protocol);
      expect(() => AbsenceNotice.fromJson({...noticeJson('n1'), 'history': null}), _protocol);
      expect(() => AbsenceNotice.fromJson({...noticeJson('n1'), 'note': 42}), _protocol);
    });
  });

  test("Toshkent vaqti: kun kaliti UTC+5 bo'yicha", () {
    expect(tashkentDayKey(DateTime.utc(2026, 12, 8, 19, 30)), '2026-12-09');
    expect(untilTashkentTime('08:50', testNow), const Duration(minutes: 17));
    expect(untilTashkentTime('08:00', testNow).isNegative, isTrue);
  });
}
