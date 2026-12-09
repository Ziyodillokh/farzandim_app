// Uy ishi (TZ U20–U23): `/school/learning` — berish, «Mening topshiriqlarim», tahrir / o'chirish, ishlar va tekshirish.
// Telefonda faqat o'z topshiriqlari (server tekshiradi).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/homework/domain/assignment.dart';
import 'package:farzandim_teacher/features/homework/domain/submission.dart';
import 'package:farzandim_teacher/features/homework/domain/teaching_load.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

const _base = '/school/learning';

class HomeworkRepository {
  HomeworkRepository(this._api);

  final ApiClient _api;

  /// Eng yangisi birinchi, 20 tadan. [pendingReview] — tekshirilmagan ishi borlari.
  Future<AssignmentPage> mine({int page = 1, bool pendingReview = false}) async {
    final data = await _api.get(
      '$_base/my-assignments',
      query: {'page': page, if (pendingReview) 'pendingReview': 'true'},
    );
    return AssignmentPage.fromJson(jsonObject(data, 'my-assignments'));
  }

  /// 1–4-sinfga maktab yoqmagan bo'lsa — `403 PRIMARY_HOMEWORK_OFF` ([HomeworkErrorCode]).
  Future<CreatedAssignment> create(NewAssignment input) async =>
      createdAssignmentFromJson(jsonObject(await _api.post('$_base/assignments', data: input.toJson()), 'assignment'));

  Future<void> update(String id, AssignmentPatch patch) async {
    if (patch.isEmpty) throw ArgumentError.value(patch, 'patch', "O'zgarish yo'q");
    await _api.patch(_assignment(id), data: patch.toJson());
  }

  Future<void> delete(String id) => _api.delete(_assignment(id));

  Future<SubmissionSheet> submissions(String assignmentId) async =>
      SubmissionSheet.fromJson(jsonObject(await _api.get('${_assignment(assignmentId)}/submissions'), 'submissions'));

  /// O'quvchi shu orada qayta yuborgan bo'lsa — `409` ([isResubmitted]).
  Future<Submission> review(String submissionId, ReviewDecision decision) async => Submission.fromJson(
    jsonObject(
      await _api.post('$_base/submissions/${Uri.encodeComponent(submissionId)}/review', data: decision.toJson()),
      'submission',
    ),
  );

  /// Uy ishi formasi uchun sinflar va fanlar; 1–4-sinfda «Berish» — faqat maktab yoqqanda.
  Future<TeachingLoad> teaching() async =>
      TeachingLoad.fromJson(jsonObject(await _api.get('/school/me/teaching'), 'teaching'));

  static String _assignment(String id) => '$_base/assignments/${Uri.encodeComponent(id)}';
}

final homeworkRepositoryProvider = Provider<HomeworkRepository>(
  (ref) => HomeworkRepository(ref.watch(parvozCoreProvider).api),
);

final AutoDisposeFutureProvider<TeachingLoad> teachingLoadProvider = FutureProvider.autoDispose<TeachingLoad>(
  (ref) => ref.watch(homeworkRepositoryProvider).teaching(),
);
