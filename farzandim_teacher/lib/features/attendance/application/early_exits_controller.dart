// Erta ketish navbati (E20, U32): bugungi so'rovlar, «Qaror kutmoqda» yuqorida (eng yaqin ketish vaqti birinchi), qaror.
// Qaror optimistik emas — PIN / barmoq izi oynasi so'rov ichida ochiladi: xodim yopsa `ActionCancelled` (xabarsiz),
// panelda / boshqa telefonda hal qilingan bo'lsa (`409`) ro'yxat yangilanadi va `ActionStale` da joriy yozuv qaytadi.

import 'package:farzandim_teacher/features/attendance/application/guarded_list.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/data/early_exit_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/early_exit.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class EarlyExitsController extends GuardedListController<EarlyExit> {
  late EarlyExitRepository _repository;

  @override
  Future<GuardedList<EarlyExit>> build() {
    _repository = ref.watch(earlyExitRepositoryProvider);
    return super.build();
  }

  @override
  String idOf(EarlyExit item) => item.id;

  @override
  Future<List<EarlyExit>> fetch() => _repository.today();

  /// Tasdiqlash yoki tayyor sabab bilan rad etish. Hal qilingan so'rovga — `ActionSkipped(unchanged)`.
  Future<ActionResult<EarlyExit>> decide(String id, EarlyExitDecision decision) async {
    final item = itemById(id);
    if (item != null && !item.isPending) return const ActionSkipped(ActionSkip.unchanged);
    final result = await guarded(id, (request) => _repository.decide(request, decision));
    if (result case ActionDone(:final value)) replace(value);
    return result;
  }
}

final AutoDisposeAsyncNotifierProvider<EarlyExitsController, GuardedList<EarlyExit>> earlyExitsControllerProvider =
    AsyncNotifierProvider.autoDispose<EarlyExitsController, GuardedList<EarlyExit>>(EarlyExitsController.new);

/// Ekran guruhlari: «Qaror kutmoqda» (ketish vaqti bo'yicha) va hal qilinganlar (server tartibi — eng yangisi birinchi).
extension EarlyExitQueue on GuardedList<EarlyExit> {
  List<EarlyExit> get pending =>
      items.where((item) => item.isPending).toList()..sort((a, b) => a.time.compareTo(b.time));

  List<EarlyExit> get decided => items.where((item) => !item.isPending).toList(growable: false);

  /// Sinf varag'i / «Sinflarim»: «Erta ketish · 1 so'rov».
  List<EarlyExit> pendingFor(String classId) => pending.where((item) => item.classId == classId).toList();

  /// «1 erta ketadi» — bugun tasdiqlangan.
  List<EarlyExit> approvedFor(String classId) =>
      items.where((item) => item.classId == classId && item.status == EarlyExitStatus.approved).toList(growable: false);
}
