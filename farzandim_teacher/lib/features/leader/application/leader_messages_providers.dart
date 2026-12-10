// Rahbar «Xabarlar»i ro'yxatlari (D06): ustoz bildirgan suhbatlar (filtr va qidiruv bo'yicha) va e'lonlar — sahifalab
// yuklanadi; tasdiq varag'i (D09) uchun — e'lon qamrovi.

import 'package:farzandim_teacher/features/leader/application/leader_paging.dart';
import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/announcement_reach.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_escalation.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class EscalationListController extends AutoDisposeFamilyAsyncNotifier<LeaderPage<Escalation>, ThreadQuery> {
  bool _disposed = false;

  @override
  Future<LeaderPage<Escalation>> build(ThreadQuery arg) {
    ref.onDispose(() => _disposed = true);
    _disposed = false;
    return ref.watch(leaderMessagesRepositoryProvider).escalations(query: arg);
  }

  Future<void> loadMore() => loadNextLeaderPage(
    read: () => state,
    write: (page) => state = AsyncData(page),
    disposed: () => _disposed,
    fetch: (page) => ref.read(leaderMessagesRepositoryProvider).escalations(query: arg, page: page),
    idOf: (item) => item.id,
  );
}

/// Ustozlar rahbariyatga bildirgan suhbatlar: «Ochiq» yoki «Hal qilingan», qidiruv bilan (faqat direktor; admin — 403).
/// Har so'rov (holat + qidiruv) — alohida ro'yxat: matn o'zgarsa eski javob ekranga chiqmaydi.
final AutoDisposeAsyncNotifierProviderFamily<EscalationListController, LeaderPage<Escalation>, ThreadQuery>
escalationListProvider = AsyncNotifierProvider.autoDispose
    .family<EscalationListController, LeaderPage<Escalation>, ThreadQuery>(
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

  Future<void> loadMore() => loadNextLeaderPage(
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
