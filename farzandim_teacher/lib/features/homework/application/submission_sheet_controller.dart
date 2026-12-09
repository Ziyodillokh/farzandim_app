// Ishlarni tekshirish (TZ U22, U23): bitta topshiriq varag'i. «Qabul» — 1 bosish, keyingi tekshirilmagan ish o'zi
// ochiladi; qaytarishda sabab majburiy. O'quvchi shu orada qayta yuborgan bo'lsa (409) — varaq qayta yuklanadi.

import 'package:farzandim_teacher/features/homework/application/my_assignments_controller.dart';
import 'package:farzandim_teacher/features/homework/data/homework_repository.dart';
import 'package:farzandim_teacher/features/homework/domain/submission.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class SubmissionSheetController extends AutoDisposeFamilyAsyncNotifier<SubmissionSheet, String> {
  @override
  Future<SubmissionSheet> build(String arg) => ref.watch(homeworkRepositoryProvider).submissions(arg);

  /// [studentId] ning ishini baholaydi va keyingi tekshirilmagan ishni qaytaradi (`null` — hammasi tekshirildi).
  Future<StudentWork?> review(String studentId, ReviewDecision decision) async {
    final sheet = state.requireValue;
    final submission = sheet.students.where((s) => s.studentId == studentId).firstOrNull?.submission;
    if (submission == null) throw StateError("Bu o'quvchi ish topshirmagan: $studentId");
    try {
      final reviewed = await ref.read(homeworkRepositoryProvider).review(submission.id, decision);
      final next = state.requireValue.withReviewed(reviewed);
      state = AsyncData(next);
      ref.invalidate(myAssignmentsFamily);
      return next.nextToReview(afterStudentId: studentId);
    } on ApiFailure catch (failure) {
      if (isResubmitted(failure)) ref.invalidateSelf();
      rethrow;
    }
  }
}

final AutoDisposeAsyncNotifierProviderFamily<SubmissionSheetController, SubmissionSheet, String>
submissionSheetProvider = AsyncNotifierProvider.autoDispose.family<SubmissionSheetController, SubmissionSheet, String>(
  SubmissionSheetController.new,
);
