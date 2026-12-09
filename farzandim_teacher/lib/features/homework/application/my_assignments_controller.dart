// «Mening topshiriqlarim» (TZ U21): sahifalangan ro'yxat; «Tekshirishga» bo'limi — `pendingReview` bilan alohida ro'yxat.

import 'package:farzandim_teacher/features/homework/data/homework_repository.dart';
import 'package:farzandim_teacher/features/homework/domain/assignment.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

@immutable
final class AssignmentListState {
  const AssignmentListState({
    required this.items,
    required this.page,
    required this.total,
    required this.hasMore,
    this.isLoadingMore = false,
  });

  factory AssignmentListState.first(AssignmentPage page) =>
      AssignmentListState(items: page.items, page: page.page, total: page.total, hasMore: page.hasMore);

  final List<MyAssignment> items;
  final int page;
  final int total;
  final bool hasMore;
  final bool isLoadingMore;

  AssignmentListState loading() =>
      AssignmentListState(items: items, page: page, total: total, hasMore: hasMore, isLoadingMore: true);

  AssignmentListState settled() => AssignmentListState(items: items, page: page, total: total, hasMore: hasMore);

  AssignmentListState append(AssignmentPage next) {
    final seen = {for (final assignment in items) assignment.id};
    return AssignmentListState(
      items: List.unmodifiable([...items, ...next.items.where((assignment) => !seen.contains(assignment.id))]),
      page: next.page,
      total: next.total,
      hasMore: next.hasMore,
    );
  }
}

class MyAssignmentsController extends AutoDisposeFamilyAsyncNotifier<AssignmentListState, bool> {
  @override
  Future<AssignmentListState> build(bool arg) async =>
      AssignmentListState.first(await ref.watch(homeworkRepositoryProvider).mine(pendingReview: arg));

  /// Keyingi sahifa. Xato bo'lsa yuklangan qatorlar qoladi, xato chaqiruvchiga.
  Future<void> loadMore() async {
    final current = state.valueOrNull;
    if (current == null || !current.hasMore || current.isLoadingMore) return;
    state = AsyncData(current.loading());
    try {
      final next = await ref.read(homeworkRepositoryProvider).mine(page: current.page + 1, pendingReview: arg);
      state = AsyncData(current.append(next));
    } on Object {
      state = AsyncData(current.settled());
      rethrow;
    }
  }
}

/// Ikkala ro'yxat birga yangilanadi (`ref.invalidate(myAssignmentsFamily)`).
final AutoDisposeAsyncNotifierProviderFamily<MyAssignmentsController, AssignmentListState, bool> myAssignmentsFamily =
    AsyncNotifierProvider.autoDispose.family<MyAssignmentsController, AssignmentListState, bool>(
      MyAssignmentsController.new,
    );

AutoDisposeFamilyAsyncNotifierProvider<MyAssignmentsController, AssignmentListState, bool> myAssignmentsProvider({
  required bool pendingReview,
}) => myAssignmentsFamily(pendingReview);
