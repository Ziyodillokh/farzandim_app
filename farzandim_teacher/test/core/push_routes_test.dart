import 'package:farzandim_teacher/core/push/push_routes.dart';
import 'package:flutter_test/flutter_test.dart';

const _uuid = '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c';

Map<String, Object?> _rollCall(Object? classId) => {
  'type': 'STAFF_PUSH',
  'kind': 'ROLLCALL',
  'classId': ?classId,
  'step': 'START',
  'count': '1',
};

void main() {
  test("ROLLCALL — sinf yo'qlamasi ekrani (START ham, REMINDER ham)", () {
    expect(pushRoute(_rollCall(_uuid)), '/classes/$_uuid/rollcall');
    expect(pushRoute({..._rollCall('c-6b'), 'step': 'REMINDER'}), '/classes/c-6b/rollcall');
  });

  test("ROLLCALL: classId yo'q, bo'sh, satr emas yoki buzuq shakl — manzil yo'q", () {
    expect(pushRoute(_rollCall(null)), isNull);
    expect(pushRoute(_rollCall('')), isNull);
    expect(pushRoute(_rollCall(42)), isNull);
    expect(pushRoute(_rollCall('../profile')), isNull);
    expect(pushRoute(_rollCall('a/b')), isNull);
    expect(pushRoute(_rollCall('c-6b?x=1')), isNull);
    expect(pushRoute(_rollCall('x' * 65)), isNull);
  });

  test("EARLY_EXIT — so'rov varag'i bilan ro'yxat; id yo'q yoki buzuq — ro'yxatning o'zi", () {
    Map<String, Object?> exit(Object? id) => {
      'type': 'STAFF_PUSH',
      'kind': 'EARLY_EXIT',
      'earlyExitId': ?id,
      'classId': 'c-6b',
      'count': '1',
    };

    expect(pushRoute(exit(_uuid)), '/classes/early-exits/$_uuid');
    expect(pushRoute(exit(null)), '/classes/early-exits');
    expect(pushRoute(exit('')), '/classes/early-exits');
    expect(pushRoute(exit(42)), '/classes/early-exits');
    expect(pushRoute(exit('../profile')), '/classes/early-exits');
    expect(pushRoute(exit('e1?x=1')), '/classes/early-exits');
  });

  test("ABSENCE_NOTICE — ariza ekrani; id yo'q yoki buzuq — arizalar ro'yxati", () {
    Map<String, Object?> notice(Object? id) => {
      'type': 'STAFF_PUSH',
      'kind': 'ABSENCE_NOTICE',
      'absenceNoticeId': ?id,
      'classId': 'c-6b',
      'count': '2',
    };

    expect(pushRoute(notice(_uuid)), '/classes/absence-notices/$_uuid');
    expect(pushRoute(notice(null)), '/classes/absence-notices');
    expect(pushRoute(notice('a/b')), '/classes/absence-notices');
    expect(pushRoute(notice('x' * 65)), '/classes/absence-notices');
  });

  test("ATTENDANCE_CONFLICT («Darsda yo'q» ham) va STEPPED_OUT — ziddiyat varag'i; id yo'q yoki buzuq — ro'yxat", () {
    for (final kind in ['ATTENDANCE_CONFLICT', 'STEPPED_OUT']) {
      Map<String, Object?> conflict(Object? id) => {
        'type': 'STAFF_PUSH',
        'kind': kind,
        'conflictId': ?id,
        'classId': 'c-6b',
        'count': '1',
      };

      expect(pushRoute(conflict(_uuid)), '/classes/conflicts/$_uuid', reason: kind);
      expect(pushRoute(conflict(null)), '/classes/conflicts', reason: kind);
      expect(pushRoute(conflict('')), '/classes/conflicts', reason: kind);
      expect(pushRoute(conflict(7)), '/classes/conflicts', reason: kind);
      expect(pushRoute(conflict('../profile')), '/classes/conflicts', reason: kind);
      expect(pushRoute(conflict('x' * 65)), '/classes/conflicts', reason: kind);
    }
  });

  test("PARENT_MESSAGE — suhbat sahifasi; id yo'q yoki buzuq — «Xabarlar»", () {
    Map<String, Object?> message(Object? id) => {
      'type': 'STAFF_PUSH',
      'kind': 'PARENT_MESSAGE',
      'threadId': ?id,
      'classId': 'c-6b',
      'count': '3',
    };

    expect(pushRoute(message(_uuid)), '/messages/thread/$_uuid');
    expect(pushRoute(message(null)), '/messages');
    expect(pushRoute(message('t 1')), '/messages');
    expect(pushRoute(message(['t-1'])), '/messages');
  });

  test("HOMEWORK_SUBMITTED — «Uy ishi» (server id bermaydi; begona maydon e'tiborsiz)", () {
    expect(
      pushRoute({'type': 'STAFF_PUSH', 'kind': 'HOMEWORK_SUBMITTED', 'classId': 'c-6b', 'count': '12'}),
      '/homework',
    );
    expect(pushRoute({'type': 'STAFF_PUSH', 'kind': 'HOMEWORK_SUBMITTED', 'count': '1'}), '/homework');
    expect(pushRoute({'type': 'STAFF_PUSH', 'kind': 'HOMEWORK_SUBMITTED', 'assignmentId': '../x'}), '/homework');
  });

  test('ANNOUNCEMENT va STAFF_DIGEST — bildirishnomalar lentasi', () {
    expect(
      pushRoute({'type': 'STAFF_PUSH', 'kind': 'ANNOUNCEMENT', 'announcementId': _uuid, 'count': '1'}),
      '/notifications',
    );
    expect(pushRoute({'type': 'STAFF_PUSH', 'kind': 'ANNOUNCEMENT'}), '/notifications');
    expect(pushRoute({'type': 'STAFF_DIGEST'}), '/notifications');
  });

  test("THREAD_ESCALATED (direktorga) — rahbar «Xabarlar»idagi suhbat; id'siz yoki buzuq — «Xabarlar»", () {
    expect(
      pushRoute({'type': 'STAFF_PUSH', 'kind': 'THREAD_ESCALATED', 'threadId': _uuid, 'count': '1'}),
      '/leader/messages/escalations/$_uuid',
    );
    expect(pushRoute({'type': 'STAFF_PUSH', 'kind': 'THREAD_ESCALATED'}), '/leader/messages');
    expect(pushRoute({'type': 'STAFF_PUSH', 'kind': 'THREAD_ESCALATED', 'threadId': '../x'}), '/leader/messages');
  });

  test("noma'lum tur, tozalash xabari va buzuq ma'lumot — manzil yo'q", () {
    expect(pushRoute({'type': 'STAFF_PUSH', 'kind': 'SOMETHING_NEW', 'classId': 'c-6b'}), isNull);
    expect(pushRoute({'type': 'STAFF_PUSH', 'kind': 42}), isNull);
    expect(pushRoute({'type': 'STAFF_SESSION_WIPE', 'sessionId': 'sid-1'}), isNull);
    expect(pushRoute({'type': 'school_attendance', 'kind': 'NOT_IN_CLASS'}), isNull);
    expect(pushRoute({'kind': 'ROLLCALL', 'classId': 'c-6b'}), isNull);
    expect(pushRoute({'type': 'STAFF_PUSH', 'classId': 'c-6b'}), isNull);
    expect(pushRoute({'type': 7, 'kind': 'ROLLCALL', 'classId': 'c-6b'}), isNull);
    expect(pushRoute(const {}), isNull);
  });
}
