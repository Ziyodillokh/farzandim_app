// Davomat ziddiyatlari (TZ U31): bugungi ochiqlar va hal qilish (sinf rahbari, `attendance.correct`).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_conflict.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ConflictRepository {
  ConflictRepository(this._api);

  final ApiClient _api;

  /// Bugungi ochiq ziddiyatlar (eng eskisi birinchi).
  Future<List<AttendanceConflict>> open() async =>
      jsonItems(await _api.get('/school/attendance/conflicts'), 'conflicts', AttendanceConflict.fromJson);

  /// Hal qilish; javob [conflict] ga qo'shiladi. Parallel ikkinchi bosish yoki panelda hal qilingan — `409 CONFLICT`.
  Future<AttendanceConflict> resolve(AttendanceConflict conflict, ConflictResolution resolution) async {
    final data = await _api.post(
      '/school/attendance/conflicts/${Uri.encodeComponent(conflict.id)}/resolve',
      data: resolution.toJson(),
    );
    return conflict.withResolution(jsonMap(data, 'conflict resolve'));
  }
}

final conflictRepositoryProvider = Provider<ConflictRepository>(
  (ref) => ConflictRepository(ref.watch(parvozCoreProvider).api),
);
