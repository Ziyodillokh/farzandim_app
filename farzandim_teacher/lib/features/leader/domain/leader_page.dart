// Sahifalangan rahbar ro'yxati: server `{ items, pagination: { page, limit, total, totalPages } }` (`paginate`).

import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

@immutable
final class LeaderPage<T extends Object> {
  const LeaderPage({
    required this.items,
    required this.page,
    required this.totalPages,
    this.openCount,
    this.isLoadingMore = false,
  });

  /// Buzilgan qator tashlab ketiladi ([lenientList]) — bitta yomon qator butun ro'yxatni yopmasin.
  factory LeaderPage.fromJson(
    Map<String, Object?> json,
    T? Function(Map<String, Object?> item) parse, {
    int? openCount,
  }) {
    final pagination = json.requireObject('pagination');
    return LeaderPage(
      items: lenientList(json, 'items', parse),
      page: pagination.requireInt('page'),
      totalPages: pagination.requireInt('totalPages'),
      openCount: openCount,
    );
  }

  final List<T> items;
  final int page;
  final int totalPages;

  /// Bildirilgan suhbatlar: ochiqlari soni (tanlangan filtrdan qat'i nazar, `counts.open`); boshqa ro'yxatda — `null`.
  final int? openCount;
  final bool isLoadingMore;

  bool get hasMore => page < totalPages;

  LeaderPage<T> loading() =>
      LeaderPage(items: items, page: page, totalPages: totalPages, openCount: openCount, isLoadingMore: true);

  LeaderPage<T> settled() => LeaderPage(items: items, page: page, totalPages: totalPages, openCount: openCount);

  /// Keyingi sahifa: shu orada yuqoriga ko'tarilgan qator ikki marta chiqmasin.
  LeaderPage<T> append(LeaderPage<T> next, String Function(T item) idOf) {
    final seen = {for (final item in items) idOf(item)};
    return LeaderPage(
      items: List.unmodifiable([...items, ...next.items.where((item) => !seen.contains(idOf(item)))]),
      page: next.page,
      totalPages: next.totalPages,
      openCount: next.openCount,
    );
  }
}
