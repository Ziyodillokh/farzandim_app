// «Eslatmalar» (TZ U57) — faqat rahbar sessiyasiga: `GET /school/leader/reminders` (faol va kelgusi, faqat ko'rish).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_reminder.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class LeaderRemindersRepository {
  LeaderRemindersRepository(this._api);

  final ApiClient _api;

  /// Faol eslatmalar odatda bir necha dona — bitta so'rovda.
  static const pageSize = 100;

  Future<ReminderList> reminders() async => ReminderList.fromJson(
    jsonObject(await _api.get('/school/leader/reminders', query: {'page': 1, 'limit': pageSize}), 'reminders'),
  );
}

final leaderRemindersRepositoryProvider = Provider<LeaderRemindersRepository>(
  (ref) => LeaderRemindersRepository(ref.watch(parvozCoreProvider).api),
);

/// Plitka («3 faol») va ro'yxat sahifasi.
final AutoDisposeFutureProvider<ReminderList> leaderRemindersProvider = FutureProvider.autoDispose<ReminderList>(
  (ref) => ref.watch(leaderRemindersRepositoryProvider).reminders(),
);
