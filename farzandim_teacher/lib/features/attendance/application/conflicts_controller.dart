// Ziddiyatlar navbati (E23·c, U31): bugungi ochiqlar; hal qilingani ro'yxatdan chiqadi. Boshqa joyda hal qilingan
// (`409`) — ro'yxat yangilanadi (u ham chiqadi), `ActionStale`.

import 'package:farzandim_teacher/features/attendance/application/guarded_list.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/data/conflict_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_conflict.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class ConflictsController extends GuardedListController<AttendanceConflict> {
  late ConflictRepository _repository;

  @override
  Future<GuardedList<AttendanceConflict>> build() {
    _repository = ref.watch(conflictRepositoryProvider);
    return super.build();
  }

  @override
  String idOf(AttendanceConflict item) => item.id;

  @override
  Future<List<AttendanceConflict>> fetch() => _repository.open();

  /// «Topildi — maktabda» ([ConflictResolution.keep]) yoki holatni tuzatish ([ConflictResolution.change]).
  Future<ActionResult<AttendanceConflict>> resolve(String id, ConflictResolution resolution) async {
    final result = await guarded(id, (conflict) => _repository.resolve(conflict, resolution));
    if (result is ActionDone<AttendanceConflict>) remove(id);
    return result;
  }
}

final AutoDisposeAsyncNotifierProvider<ConflictsController, GuardedList<AttendanceConflict>>
conflictsControllerProvider = AsyncNotifierProvider.autoDispose<ConflictsController, GuardedList<AttendanceConflict>>(
  ConflictsController.new,
);

extension ConflictQueue on GuardedList<AttendanceConflict> {
  List<AttendanceConflict> forClass(String classId) =>
      items.where((item) => item.classId == classId).toList(growable: false);
}
