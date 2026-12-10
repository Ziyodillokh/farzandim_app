// Rahbar «Xabarlar» nishoni (menyu tabi va «Rahbariyatga» bo'limi): e'tibor kutayotganlar soni —
// - ustozlar bildirgan ochiq suhbatlar (`GET /leader/escalations?status=OPEN&limit=1` → `counts.open`): faqat direktor
//   (egasi qarori), boshqa rahbar uchun so'ralmaydi;
// - rahbarga to'g'ridan-to'g'ri yozilgan, o'qilmagan suhbatlar (`GET /parent-threads/summary` → `unread`,
//   `inbox.parents`).
// `403` — shu qism bu xodimga tegishli emas: nishonda qatnashmaydi, xato ko'rsatilmaydi. Boshqa xato — oxirgi ma'lum son
// qoladi (birinchi yuklashda — qism yo'q). Yangilanadi: ilova oldingi planga qaytganda va tegishli push kelganda
// (`shell/leader_shell.dart`), suhbat o'qilganda yoki javob / holat o'zgarganda (`threadSummaryProvider` ni suhbat
// boshqaruvchisi yangilaydi), bildirilgan suhbatga javob yoki ✓ dan keyin va «Xabarlar» yangilanganda.

import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_escalation.dart';
import 'package:farzandim_teacher/features/messages/application/thread_list_controller.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Ochiq bildirilgan suhbatlar; `null` — direktor emas yoki server `403`.
final AutoDisposeFutureProvider<int?> leaderEscalationsOpenProvider = FutureProvider.autoDispose<int?>((ref) async {
  final me = await ref.watch(staffMeProvider.future);
  if (!isDirectorRole(me.role)) return null;
  try {
    return await ref.watch(leaderMessagesRepositoryProvider).openEscalationCount();
  } on RequestFailure catch (failure) {
    if (failure.statusCode == 403) return null;
    rethrow;
  }
});

/// O'qilmagan to'g'ridan-to'g'ri suhbatlar; `null` — server `403` (`inbox.parents` yo'q).
final AutoDisposeFutureProvider<int?> leaderDirectUnreadProvider = FutureProvider.autoDispose<int?>((ref) async {
  try {
    return (await ref.watch(threadSummaryProvider.future)).unread;
  } on RequestFailure catch (failure) {
    if (failure.statusCode == 403) return null;
    rethrow;
  }
});

@immutable
final class LeaderInboxBadge {
  const LeaderInboxBadge({this.escalations, this.unread});

  /// Ochiq bildirilgan suhbatlar (`null` — tegishli emas yoki hali noma'lum).
  final int? escalations;

  /// O'qilmagan to'g'ridan-to'g'ri suhbatlar (`null` — tegishli emas yoki hali noma'lum).
  final int? unread;

  /// Nishondagi son (0 — nishon yo'q).
  int get total => (escalations ?? 0) + (unread ?? 0);
}

/// Yangilanayotganda oldingi son ko'rinib turadi (nishon miltillamaydi).
final AutoDisposeProvider<LeaderInboxBadge> leaderInboxBadgeProvider = Provider.autoDispose<LeaderInboxBadge>(
  (ref) => LeaderInboxBadge(
    escalations: ref.watch(leaderEscalationsOpenProvider).valueOrNull,
    unread: ref.watch(leaderDirectUnreadProvider).valueOrNull,
  ),
);

/// Ikkala qism serverdan qayta so'raladi.
void refreshLeaderInboxBadge(WidgetRef ref) => ref
  ..invalidate(threadSummaryProvider)
  ..invalidate(leaderEscalationsOpenProvider);
