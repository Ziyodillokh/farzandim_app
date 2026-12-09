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

  test("hali ulanmagan toifalar, noma'lum tur va buzuq ma'lumot — manzil yo'q", () {
    expect(pushRoute({'type': 'STAFF_PUSH', 'kind': 'PARENT_MESSAGE', 'threadId': 't-1'}), isNull);
    expect(pushRoute({'type': 'STAFF_PUSH', 'kind': 'SOMETHING_NEW', 'classId': 'c-6b'}), isNull);
    expect(pushRoute({'type': 'STAFF_DIGEST'}), isNull);
    expect(pushRoute({'type': 'STAFF_SESSION_WIPE', 'sessionId': 'sid-1'}), isNull);
    expect(pushRoute({'kind': 'ROLLCALL', 'classId': 'c-6b'}), isNull);
    expect(pushRoute({'type': 'STAFF_PUSH', 'classId': 'c-6b'}), isNull);
    expect(pushRoute({'type': 7, 'kind': 'ROLLCALL', 'classId': 'c-6b'}), isNull);
    expect(pushRoute(const {}), isNull);
  });
}
