// «Xabarlar» ro'yxati (TZ U13): filtr va qidiruv bo'yicha sahifalab yuklanadi; menyu nishoni — alohida `summary`.

import 'package:farzandim_teacher/features/messages/data/messages_repository.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

@immutable
final class ThreadListState {
  const ThreadListState({
    required this.items,
    required this.counts,
    required this.page,
    required this.hasMore,
    this.isLoadingMore = false,
  });

  factory ThreadListState.first(ThreadPage page) =>
      ThreadListState(items: page.items, counts: page.counts, page: page.page, hasMore: page.hasMore);

  final List<ParentThread> items;
  final ThreadCounts counts;
  final int page;
  final bool hasMore;
  final bool isLoadingMore;

  ThreadListState loading() =>
      ThreadListState(items: items, counts: counts, page: page, hasMore: hasMore, isLoadingMore: true);

  ThreadListState settled() => ThreadListState(items: items, counts: counts, page: page, hasMore: hasMore);

  /// Keyingi sahifa: shu orada yuqoriga ko'tarilgan suhbat ikki marta chiqmasin.
  ThreadListState append(ThreadPage next) {
    final seen = {for (final thread in items) thread.id};
    return ThreadListState(
      items: List.unmodifiable([...items, ...next.items.where((thread) => !seen.contains(thread.id))]),
      counts: next.counts,
      page: next.page,
      hasMore: next.hasMore,
    );
  }
}

class ThreadListController extends AutoDisposeFamilyAsyncNotifier<ThreadListState, ThreadQuery> {
  MessagesRepository get _repository => ref.read(messagesRepositoryProvider);
  bool _disposed = false;

  @override
  Future<ThreadListState> build(ThreadQuery arg) async {
    ref.onDispose(() => _disposed = true);
    _disposed = false;
    return ThreadListState.first(
      await ref.watch(messagesRepositoryProvider).list(filter: arg.filter, search: arg.term),
    );
  }

  /// Keyingi sahifa. Xato bo'lsa yuklangan qatorlar qoladi, xato chaqiruvchiga (ekran xabar ko'rsatadi). Shu orada
  /// ro'yxat yangilangan yoki ekran yopilgan bo'lsa — kech kelgan sahifa tashlab yuboriladi.
  Future<void> loadMore() async {
    final current = state.valueOrNull;
    if (current == null || !current.hasMore || current.isLoadingMore) return;
    final loading = current.loading();
    state = AsyncData(loading);
    bool stillShown() => !_disposed && state is AsyncData && identical(state.value, loading);
    try {
      final next = await _repository.list(filter: arg.filter, search: arg.term, page: current.page + 1);
      if (stillShown()) state = AsyncData(current.append(next));
    } on Object {
      if (stillShown()) state = AsyncData(current.settled());
      rethrow;
    }
  }
}

final AutoDisposeAsyncNotifierProviderFamily<ThreadListController, ThreadListState, ThreadQuery> threadListProvider =
    AsyncNotifierProvider.autoDispose.family<ThreadListController, ThreadListState, ThreadQuery>(
      ThreadListController.new,
    );

/// Menyu nishoni: o'qilmagan suhbatlar soni.
final AutoDisposeFutureProvider<ThreadCounts> threadSummaryProvider = FutureProvider.autoDispose<ThreadCounts>(
  (ref) => ref.watch(messagesRepositoryProvider).summary(),
);
