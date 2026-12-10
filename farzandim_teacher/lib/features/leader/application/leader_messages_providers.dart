// Rahbar «Xabarlar»i ro'yxatlari (D06): ustoz bildirgan suhbatlar (filtr bo'yicha) va e'lonlar — sahifalab yuklanadi;
// tasdiq varag'i (D09) uchun — e'lon qamrovi.

import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/announcement_reach.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_escalation.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Keyingi sahifa. Xato bo'lsa yuklangan qatorlar qoladi, xato chaqiruvchiga (ekran xabar ko'rsatadi). Shu orada
/// ro'yxat yangilangan yoki ekran yopilgan bo'lsa — kech kelgan sahifa tashlab yuboriladi.
Future<void> _loadNextPage<T extends Object>({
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

class EscalationListController extends AutoDisposeFamilyAsyncNotifier<LeaderPage<Escalation>, ThreadFilter> {
  bool _disposed = false;

  @override
  Future<LeaderPage<Escalation>> build(ThreadFilter arg) {
    ref.onDispose(() => _disposed = true);
    _disposed = false;
    return ref.watch(leaderMessagesRepositoryProvider).escalations(filter: arg);
  }

  Future<void> loadMore() => _loadNextPage(
    read: () => state,
    write: (page) => state = AsyncData(page),
    disposed: () => _disposed,
    fetch: (page) => ref.read(leaderMessagesRepositoryProvider).escalations(filter: arg, page: page),
    idOf: (item) => item.id,
  );
}

/// Ustozlar rahbariyatga bildirgan suhbatlar: «Ochiq» yoki «Hal qilingan» (faqat direktor; admin — 403).
final AutoDisposeAsyncNotifierProviderFamily<EscalationListController, LeaderPage<Escalation>, ThreadFilter>
escalationListProvider = AsyncNotifierProvider.autoDispose
    .family<EscalationListController, LeaderPage<Escalation>, ThreadFilter>(
      EscalationListController.new,
    );

class AnnouncementListController extends AutoDisposeAsyncNotifier<LeaderPage<Announcement>> {
  bool _disposed = false;

  @override
  Future<LeaderPage<Announcement>> build() {
    ref.onDispose(() => _disposed = true);
    _disposed = false;
    return ref.watch(leaderMessagesRepositoryProvider).announcements();
  }

  Future<void> loadMore() => _loadNextPage(
    read: () => state,
    write: (page) => state = AsyncData(page),
    disposed: () => _disposed,
    fetch: (page) => ref.read(leaderMessagesRepositoryProvider).announcements(page: page),
    idOf: (item) => item.id,
  );
}

/// So'nggi e'lonlar (vasiylarga va xodimlarga birga, yangisi birinchi).
final AutoDisposeAsyncNotifierProvider<AnnouncementListController, LeaderPage<Announcement>> announcementListProvider =
    AsyncNotifierProvider.autoDispose<AnnouncementListController, LeaderPage<Announcement>>(
      AnnouncementListController.new,
    );

/// Tasdiq varag'i ochilganda: e'lon kimga yetadi va qachon ketadi. Varaq yopilsa tashlanadi — keyingi ochilishda yangi
/// hisob (tanaffus vaqti o'tib ketgan bo'lishi mumkin).
final AutoDisposeFutureProviderFamily<AnnouncementReach, AnnouncementAudience> announcementReachProvider =
    FutureProvider.autoDispose.family<AnnouncementReach, AnnouncementAudience>(
      (ref, audience) async {
        try {
          return await ref.watch(leaderMessagesRepositoryProvider).reach(audience);
        } on ApiFailure catch (failure) {
          // Varaq sonlarsiz ochiladi (yuborish to'xtamaydi); sabab faqat jurnalga.
          debugPrint('ustoz: announcement reach unavailable — ${failure.runtimeType}');
          rethrow;
        }
      },
    );
