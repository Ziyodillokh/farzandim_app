// 1-dars yo'qlamasi (TZ U37–U39): menga tegishli yo'qlamalar va tasdiqlash (faqat istisnolar). 10 soniyalik «ortga
// qaytarish» — ilovada (`RollCallController`): so'rov kechiktirib yuboriladi, server bu haqda bilmaydi.

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/attendance/common/attendance_errors.dart';
import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Yo'qlamani olib bo'lmaydi (server `409`): `off` — maktabda yo'qlama yoqilmagan (AUTO); `notOpen` — oyna hali
/// ochilmagan; `closed` — oyna yopilgan («kelmadi» eshik ma'lumotidan ketadi); `taken` — bugun allaqachon tasdiqlangan;
/// `missing` — ro'yxatda bu sinf yo'q (oluvchi boshqa xodim yoki oyna tashqarisida).
enum RollCallBlock { off, notOpen, closed, taken, missing }

/// Server xatosidan yo'qlama to'sig'i; boshqa xato — `null`.
RollCallBlock? rollCallBlockOf(ApiFailure failure) {
  bool named(String name) => isNamedError(failure, 409, name);
  if (named(AttendanceErrorName.rollCallOff)) return RollCallBlock.off;
  if (named(AttendanceErrorName.rollCallNotOpen)) return RollCallBlock.notOpen;
  if (named(AttendanceErrorName.rollCallClosed)) return RollCallBlock.closed;
  if (named(AttendanceErrorName.rollCallTaken)) return RollCallBlock.taken;
  return null;
}

class RollCallRepository {
  RollCallRepository(this._api);

  final ApiClient _api;

  /// Rejim, oyna va men oladigan yo'qlamalar (oyna ochiq yoki bugun tasdiqlangan).
  Future<RollCallBoard> current() async =>
      RollCallBoard.fromJson(jsonMap(await _api.get('/school/attendance/roll-calls/current'), 'roll calls'));

  /// Tasdiqlash: [marks] — faqat standartdan farqli belgilar (o'quvchi → belgi). Javob — tasdiqlangan yo'qlama.
  /// `409 ROLLCALL_*` — [rollCallBlockOf]; sinfda yo'q o'quvchi yoki noto'g'ri belgi — `400` (`marks: <id>`).
  Future<RollCall> confirm(String classId, Map<String, RollCallOutcome> marks) async {
    final data = await _api.post(
      '/school/attendance/roll-calls',
      data: {
        'classId': classId,
        'marks': [
          for (final entry in marks.entries) {'studentId': entry.key, 'mark': entry.value.wire},
        ],
      },
    );
    return RollCall.fromJson(jsonMap(data, 'roll call'));
  }
}

final rollCallRepositoryProvider = Provider<RollCallRepository>(
  (ref) => RollCallRepository(ref.watch(parvozCoreProvider).api),
);
