// «Sababli» arizalar (E24, U35): kutilayotganlar yuqorida; tasdiq — 1 bosish, rad etish — sabab bilan (ilovada
// tekshiriladi: bo'sh — yuborilmaydi), «ma'lumotnoma ko'rildi» — bir martalik belgi. Boshqa joyda qaror qilingan
// (`409`) — ro'yxat yangilanadi, `ActionStale` da joriy ariza.

import 'package:farzandim_teacher/features/attendance/application/guarded_list.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/data/absence_notice_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/absence_notice.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class AbsenceNoticesController extends GuardedListController<AbsenceNotice> {
  late AbsenceNoticeRepository _repository;

  @override
  Future<GuardedList<AbsenceNotice>> build() {
    _repository = ref.watch(absenceNoticeRepositoryProvider);
    return super.build();
  }

  @override
  String idOf(AbsenceNotice item) => item.id;

  @override
  Future<List<AbsenceNotice>> fetch() => _repository.list();

  Future<ActionResult<AbsenceNotice>> decide(String id, AbsenceNoticeDecision decision) async {
    if (decision case AbsenceNoticeReject(:final reason)) {
      final text = reason.trim();
      if (text.isEmpty) return const ActionSkipped(ActionSkip.reasonRequired);
      if (text.length > absenceRejectReasonMaxLength) return const ActionSkipped(ActionSkip.reasonTooLong);
    }
    final item = itemById(id);
    if (item != null && !item.isPending) return const ActionSkipped(ActionSkip.unchanged);
    final result = await guarded(id, (_) => _repository.decide(id, decision));
    if (result case ActionDone(:final value)) replace(value);
    return result;
  }

  /// «Ma'lumotnoma ko'rildi» — faqat yoqiladi (qaytarib bo'lmaydi).
  Future<ActionResult<AbsenceNotice>> markCertificateSeen(String id) async {
    final item = itemById(id);
    if (item != null && item.certificateSeen) return const ActionSkipped(ActionSkip.unchanged);
    final result = await guarded(id, (_) => _repository.markCertificateSeen(id));
    if (result case ActionDone(:final value)) replace(value);
    return result;
  }
}

final AutoDisposeAsyncNotifierProvider<AbsenceNoticesController, GuardedList<AbsenceNotice>>
absenceNoticesControllerProvider =
    AsyncNotifierProvider.autoDispose<AbsenceNoticesController, GuardedList<AbsenceNotice>>(
      AbsenceNoticesController.new,
    );

extension AbsenceNoticeQueue on GuardedList<AbsenceNotice> {
  List<AbsenceNotice> get pending => items.where((item) => item.isPending).toList(growable: false);

  List<AbsenceNotice> get decided => items.where((item) => !item.isPending).toList(growable: false);

  /// Sinf kuni ro'yxati (E18): «Ota-ona: 2-darsdan keyin keladi» va «Sababli» tanlovi — shu kunni qamragan faol ariza.
  AbsenceNotice? activeFor(String studentId, String day) {
    for (final item in items) {
      if (item.studentId == studentId && item.isActive && item.covers(day)) return item;
    }
    return null;
  }
}
