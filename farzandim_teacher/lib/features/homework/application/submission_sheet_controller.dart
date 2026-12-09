// Ishlarni tekshirish (TZ U22, U23): bitta topshiriq varag'i. «Qabul» — 1 bosish, keyingi tekshirilmagan ish o'zi
// ochiladi; qaytarishda sabab majburiy. O'quvchi shu orada qayta yuborgan bo'lsa (409) — varaq qayta yuklanadi.

import 'package:farzandim_teacher/features/homework/application/my_assignments_controller.dart';
import 'package:farzandim_teacher/features/homework/data/homework_repository.dart';
import 'package:farzandim_teacher/features/homework/domain/submission.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class SubmissionSheetController extends AutoDisposeFamilyAsyncNotifier<SubmissionSheet, String> {
  bool _disposed = false;

  @override
  Future<SubmissionSheet> build(String arg) {
    ref.onDispose(() => _disposed = true);
    _disposed = false;
    return ref.watch(homeworkRepositoryProvider).submissions(arg);
  }

  /// [studentId] ning ishini baholaydi va keyingi tekshirilmagan ishni qaytaradi (`null` — hammasi tekshirildi yoki
  /// ekran yopildi). Shu orada varaq qayta yuklangan bo'lsa — keyingi ish yangi varaqdan.
  Future<StudentWork?> review(String studentId, ReviewDecision decision) async {
    final sheet = state.valueOrNull ?? await future;
    final submission = sheet.students.where((s) => s.studentId == studentId).firstOrNull?.submission;
    if (submission == null) throw StateError("Bu o'quvchi ish topshirmagan: $studentId");
    try {
      final reviewed = await ref.read(homeworkRepositoryProvider).review(submission.id, decision);
      if (_disposed) return null;
      ref.invalidate(myAssignmentsFamily);
      if (state case AsyncData(:final value)) {
        final next = value.withReviewed(reviewed);
        state = AsyncData(next);
        return next.nextToReview(afterStudentId: studentId);
      }
      return (await future).nextToReview(afterStudentId: studentId);
    } on ApiFailure catch (failure) {
      if (isResubmitted(failure) && !_disposed) ref.invalidateSelf();
      rethrow;
    }
  }
}

final AutoDisposeAsyncNotifierProviderFamily<SubmissionSheetController, SubmissionSheet, String>
submissionSheetProvider = AsyncNotifierProvider.autoDispose.family<SubmissionSheetController, SubmissionSheet, String>(
  SubmissionSheetController.new,
);
