// Rahbar ro'yxatlari (cheklar, oilalar, audit, ustoz bildirgan suhbatlar, e'lonlar) uchun umumiy sahifalash:
// «Yana ko'rsatish» keyingi sahifani qo'shadi.

import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Keyingi sahifa. Xato bo'lsa yuklangan qatorlar qoladi, xato chaqiruvchiga (ekran xabar ko'rsatadi). Shu orada
/// ro'yxat yangilangan yoki ekran yopilgan bo'lsa — kech kelgan sahifa tashlab yuboriladi.
Future<void> loadNextLeaderPage<T extends Object>({
  required AsyncValue<LeaderPage<T>> Function() read,
  required void Function(LeaderPage<T> page) write,
  required bool Function() disposed,
  required Future<LeaderPage<T>> Function(int page) fetch,
  required String Function(T item) idOf,
}) async {
  final current = read().valueOrNull;
  if (current == null || !current.hasMore || current.isLoadingMore) return;
  final loading = current.loading();
  write(loading);
  bool stillShown() {
    final now = read();
    return !disposed() && now is AsyncData && identical(now.value, loading);
  }

  try {
    final next = await fetch(current.page + 1);
    if (stillShown()) write(current.append(next, idOf));
  } on Object {
    if (stillShown()) write(current.settled());
    rethrow;
  }
}

/// Sahifalangan ro'yxat boshqaruvchisi: birinchi sahifa [fetch] bilan, keyingilari [loadMore] bilan
/// ([loadNextLeaderPage] qoidasi bilan).
abstract class LeaderPagedController<T extends Object, A> extends AutoDisposeFamilyAsyncNotifier<LeaderPage<T>, A> {
  bool _disposed = false;

  Future<LeaderPage<T>> fetch(A arg, int page);

  String idOf(T item);

  @override
  Future<LeaderPage<T>> build(A arg) {
    ref.onDispose(() => _disposed = true);
    _disposed = false;
    return fetch(arg, 1);
  }

  Future<void> loadMore() => loadNextLeaderPage(
    read: () => state,
    write: (page) => state = AsyncData(page),
    disposed: () => _disposed,
    fetch: (page) => fetch(arg, page),
    idOf: idOf,
  );
}
