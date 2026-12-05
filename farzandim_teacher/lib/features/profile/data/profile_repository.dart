// Profil ma'lumoti (TZ U06, U08): «Qurilmalarim», boshqa qurilmani chiqarish va hisobni o'chirish so'rovi.

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/profile/domain/device_session.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ProfileRepository {
  ProfileRepository(this._api);

  final ApiClient _api;

  /// Joriy telefon birinchi, qolganlari oxirgi faollik bo'yicha.
  Future<List<DeviceSession>> sessions() async {
    final data = await _api.get('/school/auth/sessions');
    final items = data is Map ? data['items'] : null;
    if (items is! List) throw const ProtocolFailure('sessions');
    final sessions = [
      for (final item in items)
        if (item is Map)
          DeviceSession.fromJson(item.cast<String, Object?>())
        else
          throw const ProtocolFailure('session'),
    ];
    return sessions..sort(
      (a, b) => a.isCurrent != b.isCurrent ? (a.isCurrent ? -1 : 1) : b.lastUsedAt.compareTo(a.lastUsedAt),
    );
  }

  /// Boshqa qurilmani (masalan, ochiq qolgan brauzerni) chiqarish.
  Future<void> revoke(String sessionId) => _api.delete('/school/auth/sessions/${Uri.encodeComponent(sessionId)}');

  /// Hisobni o'chirish so'rovi (TZ U08): server barcha sessiyalarni yopadi va direktorga xabar beradi.
  /// Direktor va psixolog hisoblari — 409 (`CONFLICT`): Parvoz operatori orqali.
  Future<void> requestDeletion() => _api.post('/school/auth/deletion-request', data: {'confirm': true});
}

final profileRepositoryProvider = Provider<ProfileRepository>(
  (ref) => ProfileRepository(ref.watch(parvozCoreProvider).api),
);

final AutoDisposeFutureProvider<List<DeviceSession>> deviceSessionsProvider =
    FutureProvider.autoDispose<List<DeviceSession>>((ref) => ref.watch(profileRepositoryProvider).sessions());
