// Uy ishini berish, tahrirlash va o'chirish (TZ U20, U21): muvaffaqiyatdan keyin ro'yxatlar yangilanadi. Xatolar
// chaqiruvchiga (ekran: `PRIMARY_HOMEWORK_OFF`, maydon xatosi va hokazo).

import 'package:farzandim_teacher/features/homework/application/my_assignments_controller.dart';
import 'package:farzandim_teacher/features/homework/application/submission_sheet_controller.dart';
import 'package:farzandim_teacher/features/homework/data/homework_repository.dart';
import 'package:farzandim_teacher/features/homework/domain/assignment.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class HomeworkActions {
  HomeworkActions(this._ref);

  final Ref _ref;

  HomeworkRepository get _repository => _ref.read(homeworkRepositoryProvider);

  /// Natijada server qo'ygan muddat — ekran «Shanba, keyingi dars» deb ko'rsatadi.
  Future<CreatedAssignment> create(NewAssignment input) async {
    final created = await _repository.create(input);
    _ref.invalidate(myAssignmentsFamily);
    return created;
  }

  Future<void> update(String id, AssignmentPatch patch) async {
    await _repository.update(id, patch);
    _refresh(id);
  }

  /// O'chirilgan topshiriq varag'i qayta so'ralmaydi — ochiq ekran 404 ko'rsatib chaqnamasin (u baribir yopiladi).
  Future<void> delete(String id) async {
    await _repository.delete(id);
    _ref.invalidate(myAssignmentsFamily);
  }

  void _refresh(String id) {
    _ref
      ..invalidate(myAssignmentsFamily)
      ..invalidate(submissionSheetProvider(id));
  }
}

final homeworkActionsProvider = Provider<HomeworkActions>(HomeworkActions.new);
