// «Boshqaruv» ro'yxatlari (cheklar, oilalar, audit) uchun umumiy sahifalash: «Yana ko'rsatish» keyingi sahifani qo'shadi.
// `leader_messages_providers.dart` dagi yordamchi bilan bir xil qoida (u fayl «Xabarlar» bo'liminiki — o'zgartirilmadi).

import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Sahifalangan ro'yxat boshqaruvchisi: birinchi sahifa [fetch] bilan, keyingilari [loadMore] bilan. Xato bo'lsa
/// yuklangan qatorlar qoladi, xato chaqiruvchiga (ekran xabar ko'rsatadi). Shu orada ro'yxat yangilangan yoki ekran
/// yopilgan bo'lsa — kech kelgan sahifa tashlab yuboriladi.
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

  Future<void> loadMore() async {
    final current = state.valueOrNull;
    if (current == null || !current.hasMore || current.isLoadingMore) return;
    final loading = current.loading();
    state = AsyncData(loading);
    bool stillShown() => !_disposed && state is AsyncData && identical(state.valueOrNull, loading);

    try {
      final next = await fetch(arg, current.page + 1);
      if (stillShown()) state = AsyncData(current.append(next, idOf));
    } on Object {
      if (stillShown()) state = AsyncData(current.settled());
      rethrow;
    }
  }
}
