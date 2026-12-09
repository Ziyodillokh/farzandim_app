// «Sinflarim» va sinf kuni (TZ U10, U29, U30): o'qituvchi sinflari (`/auth/me`), bugungi ro'yxat, belgilash
// (`expectedStatus` bilan — oraliqda karta tegilgan bo'lsa ustidan yozilmaydi) va o'tgan kunni tuzatish.
// Faqat telefon ro'yxatidagi yo'llar (backend `mobile-routes.ts`).
//
// Qayta yuborish: `ApiClient` har yozish so'roviga `Idempotency-Key` qo'yadi va 401 / qayta tasdiqdan keyingi qayta
// yuborish o'sha kalit bilan ketadi. Ilova darajasidagi «qayta urinish» — yangi so'rov (yangi kalit); u ham xavfsiz:
// natija allaqachon shunday bo'lsa server 409 emas, o'zgarishsiz yozuvni qaytaradi.

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/attendance/common/attendance_errors.dart';
import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/attendance/domain/teacher_class.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ClassAttendanceRepository {
  ClassAttendanceRepository(this._api);

  final ApiClient _api;

  /// O'qituvchi sinflari va ruxsatlari (`/auth/me` — telefonda doim `OWN_CLASS`).
  Future<TeacherClasses> teacherClasses() async =>
      TeacherClasses.fromMe(jsonMap(await _api.get('/school/auth/me'), 'me'));

  /// Bugungi ro'yxat, «Kutilmoqda» yuqorida.
  Future<ClassDay> classDay(String classId) async {
    final data = await _api.get(
      '/school/attendance/classes/${Uri.encodeComponent(classId)}/today',
      query: const {'order': 'waiting'},
    );
    return ClassDay.fromJson(jsonMap(data, 'class day'));
  }

  /// Bugungi belgilash. [expected] — ro'yxat ko'rsatgan holat (`null` — «Kutilmoqda»); u doim yuboriladi (yo'q kalit —
  /// panel rejimi, tekshiruvsiz). Mavjud holatni o'zgartirishda [reason] majburiy (server `400 reason`).
  Future<MarkOutcome> mark({
    required String studentId,
    required AttendanceStatus status,
    required AttendanceStatus? expected,
    String reason = '',
  }) async {
    try {
      final data = await _api.post(
        '/school/attendance/mark',
        data: {
          'studentId': studentId,
          'status': status.wire,
          'expectedStatus': expected?.wire,
          if (reason.isNotEmpty) 'reason': reason,
        },
      );
      return MarkApplied(AttendanceRecord.fromJson(jsonMap(data, 'mark')));
    } on RequestFailure catch (failure) {
      if (!isNamedError(failure, 409, AttendanceErrorName.statusChanged)) rethrow;
      if (!failure.body.containsKey('current')) throw const ProtocolFailure('mark: current expected');
      final current = failure.body['current'];
      return MarkStatusChanged(current == null ? null : AttendanceRecord.fromJson(jsonMap(current, 'mark.current')));
    }
  }

  /// Bugun yoki o'tgan o'quv kuni [date] ni tuzatish (sabab majburiy). Telefonda — bugun + 3 o'quv kuni.
  Future<CorrectionOutcome> correct({
    required String studentId,
    required String date,
    required AttendanceStatus status,
    required String reason,
  }) async {
    try {
      final data = await _api.post(
        '/school/attendance/corrections',
        data: {'studentId': studentId, 'date': date, 'status': status.wire, 'reason': reason},
      );
      return CorrectionApplied(AttendanceRecord.fromJson(jsonMap(data, 'correction')));
    } on RequestFailure catch (failure) {
      if (isOutsideMobileWindow(failure)) return const CorrectionOutsideWindow();
      rethrow;
    }
  }
}

final classAttendanceRepositoryProvider = Provider<ClassAttendanceRepository>(
  (ref) => ClassAttendanceRepository(ref.watch(parvozCoreProvider).api),
);
