// O'tgan kunni tuzatish (U30): telefonda faqat bugun va oldingi 3 o'quv kuni. Aniq chegarani (smena kunlari, bayramlar)
// server biladi — undan eskisi `ActionOutsideWindow` («Maktab panelida tuzating»). Holat — so'rov ketyaptimi (tugma
// yopiq, ikki marta bosish e'tiborsiz). Bugungi holatni o'zgartirish — `ClassDayController.mark` (sabab bilan).

import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/data/class_attendance_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Holat: `true` — tuzatish yuborilyapti.
class CorrectionController extends AutoDisposeNotifier<bool> {
  late ClassAttendanceRepository _repository;

  @override
  bool build() {
    _repository = ref.watch(classAttendanceRepositoryProvider);
    return false;
  }

  /// [date] — `YYYY-MM-DD`; [reason] majburiy (≤ 200).
  Future<ActionResult<AttendanceRecord>> submit({
    required String studentId,
    required String date,
    required AttendanceStatus status,
    required String reason,
  }) async {
    if (state) return const ActionSkipped(ActionSkip.busy);
    final text = reason.trim();
    if (text.isEmpty) return const ActionSkipped(ActionSkip.reasonRequired);
    if (text.length > attendanceReasonMaxLength) return const ActionSkipped(ActionSkip.reasonTooLong);
    state = true;
    try {
      final outcome = await _repository.correct(studentId: studentId, date: date, status: status, reason: text);
      return switch (outcome) {
        CorrectionApplied(:final record) => ActionDone(record),
        CorrectionOutsideWindow() => const ActionOutsideWindow(),
      };
    } on ApiFailure catch (failure) {
      return ActionFailed(failure);
    } finally {
      state = false;
    }
  }
}

final AutoDisposeNotifierProvider<CorrectionController, bool> correctionControllerProvider =
    NotifierProvider.autoDispose<CorrectionController, bool>(CorrectionController.new);
