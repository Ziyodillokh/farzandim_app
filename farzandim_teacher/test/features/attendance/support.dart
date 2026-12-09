// Davomat testlari uchun: ilovaning soxta serveri (`FakeServer`, haqiqiy `ParvozCore`) ustiga so'rovlarni to'liq yozib
// boradigan server, ulangan sessiya, boshqariladigan soat va taymer hamda server javoblari namunalari.

import 'dart:async';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';

/// So'rovlarni (query va sarlavhalar bilan) yozib boradi.
class RecordingServer extends FakeServer {
  RecordingServer() {
    on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()));
  }

  final requests = <RequestOptions>[];

  /// `METHOD /path` bo'yicha oxirgi so'rov.
  RequestOptions? last(String method, String path) {
    for (final request in requests.reversed) {
      if (request.method == method && request.uri.path == '/api$path') return request;
    }
    return null;
  }

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) {
    requests.add(options);
    return super.fetch(options, requestStream, cancelFuture);
  }
}

/// Qo'lda ishga tushiriladigan taymer (10 soniyani kutmasdan).
class FakeTimers {
  final timers = <FakeTimer>[];

  Timer start(Duration duration, void Function() callback) {
    final timer = FakeTimer(duration, callback);
    timers.add(timer);
    return timer;
  }

  Iterable<FakeTimer> get active => timers.where((timer) => timer.isActive);

  /// Faol taymerlarni «vaqti keldi» qiladi.
  void fireAll() {
    for (final timer in active.toList()) {
      timer.fire();
    }
  }
}

class FakeTimer implements Timer {
  FakeTimer(this.duration, this._callback);

  final Duration duration;
  final void Function() _callback;
  bool _active = true;

  void fire() {
    if (!_active) return;
    _active = false;
    _callback();
  }

  @override
  void cancel() => _active = false;

  @override
  bool get isActive => _active;

  @override
  int get tick => _active ? 0 : 1;
}

/// 2026-12-09 08:33 (Toshkent) — yo'qlama oynasi ichida.
final DateTime testNow = DateTime.utc(2026, 12, 9, 3, 33);

/// Ulangan (omborda sessiya bor) yadro.
ParvozCore signedInCore(FakeServer server) => fakeCore(
  server,
  store: MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s')),
);

ProviderContainer attendanceContainer(ParvozCore core, {FakeTimers? timers, DateTime Function()? now}) {
  final container = ProviderContainer(
    overrides: [
      parvozCoreProvider.overrideWithValue(core),
      attendanceClockProvider.overrideWithValue(now ?? () => testNow),
      if (timers != null) attendanceTimerProvider.overrideWithValue(timers.start),
    ],
  );
  return container;
}

// ── Server javoblari (backend ko'rinishlari) ─────────────────────────

Map<String, Object?> recordJson(
  String studentId, {
  String status = 'PRESENT',
  String source = 'CARD',
  String? inAt = '07:48',
  List<Map<String, Object?>> corrections = const [],
}) => {
  'id': 'rec-$studentId',
  'date': '2026-12-09',
  'studentId': studentId,
  'classId': 'c-6b',
  'status': status,
  'inAt': inAt,
  'outAt': null,
  'source': source,
  'corrections': corrections,
  'parentNotified': false,
};

Map<String, Object?> rowJson(String studentId, String name, {Map<String, Object?>? record}) => {
  'studentId': studentId,
  'name': name,
  'studentCode': 'P-$studentId',
  'classId': 'c-6b',
  'className': '6-B',
  'device': 'ANDROID',
  'record': record,
};

Map<String, Object?> classDayJson(List<Map<String, Object?>> rows) => {
  'date': '2026-12-09',
  'className': '6-B',
  'shiftName': '1-smena',
  'schoolDay': true,
  'rows': rows,
};

Map<String, Object?> meJson() => {
  'staff': {'id': 'st-1', 'fullName': 'Tosheva Malika', 'role': 'HOMEROOM'},
  'school': {'id': 'sc-1', 'code': '24', 'name': '24-maktab'},
  'scope': 'OWN_CLASS',
  'classIds': ['c-6b', 'c-7a'],
  'classes': [
    {
      'id': 'c-6b',
      'name': '6-B',
      'hats': ['HOMEROOM', 'TEACHER'],
      'subjects': ['MATH'],
    },
    {
      'id': 'c-7a',
      'name': '7-A',
      'hats': ['TEACHER'],
      'subjects': ['MATH'],
    },
  ],
  'permissions': ['attendance.view', 'attendance.mark', 'attendance.correct', 'attendance.earlyExit'],
  'shells': ['TEACHER'],
};

Map<String, Object?> rollStudentJson(
  String id, {
  bool entered = true,
  String? recordStatus,
  String? outcome,
}) => {
  'id': id,
  'name': "O'quvchi $id",
  'entered': entered,
  'recordStatus': recordStatus,
  'outcome': outcome ?? (entered ? 'IN_CLASS' : 'ABSENT'),
};

Map<String, Object?> rollCallJson({
  String status = 'OPEN',
  bool doorData = true,
  List<Map<String, Object?>>? students,
}) => {
  'id': status == 'OPEN' ? null : 'rc-1',
  'classId': 'c-6b',
  'className': '6-B',
  'date': '2026-12-09',
  'periodNo': 1,
  'lessonStart': '08:30',
  'closesAt': '08:50',
  'status': status,
  'doorData': doorData,
  'students':
      students ??
      [
        rollStudentJson('s1'),
        rollStudentJson('s2', entered: false),
        rollStudentJson('s3', entered: false, recordStatus: 'EXCUSED', outcome: 'EXCUSED'),
      ],
};

Map<String, Object?> boardJson({String mode = 'ROLLCALL', List<Map<String, Object?>>? items}) => {
  'absenceMode': mode,
  'rollCallWindowMinutes': 20,
  'absenceModeChangedAt': '2026-12-01T05:00:00.000Z',
  'items': items ?? [rollCallJson()],
};

Map<String, Object?> earlyExitJson(
  String id, {
  String status = 'PENDING',
  String time = '12:00',
  String? rejectReason,
}) => {
  'id': id,
  'studentId': 'stu-$id',
  'classId': 'c-6b',
  'date': '2026-12-09',
  'time': time,
  'reason': 'Shifokor qabuli',
  'pickupBy': 'Karimov Akmal · otasi',
  'status': status,
  'requestedAt': '2026-12-09T04:02:00.000Z',
  'decidedByStaffId': status == 'PENDING' ? null : 'st-1',
  'decidedAt': status == 'PENDING' ? null : '2026-12-09T04:10:00.000Z',
  'rejectReason': rejectReason,
  'studentName': 'Karimov Aziz',
  'className': '6-B',
  'decidedByName': null,
};

/// Qaror javobi — `toEarlyExitView` (ismlarsiz).
Map<String, Object?> earlyExitDecisionJson(String id, {required String status, String? rejectReason}) =>
    Map.of(earlyExitJson(id, status: status, rejectReason: rejectReason))
      ..remove('studentName')
      ..remove('className')
      ..remove('decidedByName');

Map<String, Object?> conflictJson(String id, {String kind = 'NOT_IN_CLASS', String status = 'OPEN'}) => {
  'id': id,
  'kind': kind,
  'studentId': 'stu-$id',
  'classId': 'c-6b',
  'date': '2026-12-09',
  'time': '08:34',
  'at': '2026-12-09T03:34:00.000Z',
  'status': status,
  'resolution': status == 'OPEN' ? null : 'CONFIRMED',
  'resolvedByStaffId': status == 'OPEN' ? null : 'st-1',
  'resolvedAt': status == 'OPEN' ? null : '2026-12-09T03:40:00.000Z',
  'studentName': 'Yusupov Kamron',
  'className': '6-B',
  'record': recordJson('stu-$id', inAt: '07:52'),
};

Map<String, Object?> noticeJson(
  String id, {
  String status = 'PENDING',
  String fromDate = '2026-12-09',
  String toDate = '2026-12-09',
  String? certificateSeenAt,
}) => {
  'id': id,
  'studentId': 'stu-$id',
  'classId': 'c-6b',
  'fromDate': fromDate,
  'toDate': toDate,
  'reason': 'ILLNESS',
  'status': status,
  'submittedAt': '2026-12-09T02:40:00.000Z',
  'decidedAt': status == 'PENDING' ? null : '2026-12-09T02:52:00.000Z',
  'rejectReason': status == 'REJECTED' ? "Ma'lumotnoma keltiring" : null,
  'certificateSeenAt': certificateSeenAt,
  'history': [
    {'kind': 'SUBMITTED', 'at': '2026-12-09T02:40:00.000Z', 'by': 'PARENT'},
    if (status != 'PENDING') {'kind': status, 'at': '2026-12-09T02:52:00.000Z', 'by': 'HOMEROOM'},
  ],
  'studentName': 'Karimova Aziza',
  'className': '6-B',
  'note': 'Shifokorga boradi, 2-darsdan keyin keladi.',
  'guardianName': 'Karimova Dilnoza',
  'decidedByName': status == 'PENDING' ? null : 'Tosheva Malika',
  'certificateSeenByName': null,
};
