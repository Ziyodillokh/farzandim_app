// Bildirishnomalar lentasi (TZ U44): `GET /school/notifications/feed` — panel bilan umumiy; o'qilganlik ham umumiy
// (`POST /school/notifications/read` — `{ items: [{ id, at }] }`, `POST /school/notifications/read-all`).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum NotificationTone { destructive, warning, info, success }

class StaffNotification {
  const StaffNotification({
    required this.id,
    required this.kind,
    required this.at,
    required this.atRaw,
    required this.tone,
    required this.params,
    required this.read,
    this.subject,
  });

  /// Shakli buzuq yozuv — `null` (lenta qolganlarini ko'rsataveradi).
  static StaffNotification? tryParse(Object? json) {
    if (json is! Map) return null;
    final id = json['id'];
    final kind = json['kind'];
    final atRaw = json['at'];
    final at = atRaw is String ? DateTime.tryParse(atRaw) : null;
    if (id is! String || kind is! String || atRaw is! String || at == null) return null;
    final params = json['params'];
    final subject = json['subject'];
    return StaffNotification(
      id: id,
      kind: kind,
      at: at.toLocal(),
      atRaw: atRaw,
      tone: switch (json['tone']) {
        'destructive' => NotificationTone.destructive,
        'warning' => NotificationTone.warning,
        'success' => NotificationTone.success,
        _ => NotificationTone.info,
      },
      params: {
        if (params is Map)
          for (final MapEntry(:key, :value) in params.entries)
            if (key is String && (value is String || value is num)) key: '$value',
      },
      subject: subject is Map && subject['uz'] is String ? subject['uz']! as String : null,
      read: json['read'] == true,
    );
  }

  final String id;
  final String kind;
  final DateTime at;

  /// Server yuborgan vaqt — o'qildi belgisi kaliti (`id@at`) aynan shu qiymat bilan tuziladi.
  final String atRaw;
  final NotificationTone tone;
  final Map<String, String> params;
  final String? subject;
  final bool read;
}

class NotificationsRepository {
  NotificationsRepository(this._api);

  final ApiClient _api;

  Future<List<StaffNotification>> feed() async {
    final data = await _api.get('/school/notifications/feed');
    if (data is! List) throw const ProtocolFailure('notifications/feed');
    return [for (final item in data) ?StaffNotification.tryParse(item)];
  }

  Future<void> markRead(Iterable<StaffNotification> items) async {
    final unread = [
      for (final n in items)
        if (!n.read) {'id': n.id, 'at': n.atRaw},
    ];
    if (unread.isEmpty) return;
    await _api.post('/school/notifications/read', data: {'items': unread});
  }

  Future<void> markAllRead() => _api.post('/school/notifications/read-all');
}

final notificationsRepositoryProvider = Provider<NotificationsRepository>(
  (ref) => NotificationsRepository(ref.watch(parvozCoreProvider).api),
);

final AutoDisposeFutureProvider<List<StaffNotification>> notificationsProvider =
    FutureProvider.autoDispose<List<StaffNotification>>((ref) => ref.watch(notificationsRepositoryProvider).feed());

/// Qo'ng'iroqcha nuqtasi: o'qilmagan bormi (yuklanmagan / xato — yo'q deb).
final AutoDisposeProvider<bool> hasUnreadNotificationsProvider = Provider.autoDispose<bool>(
  (ref) => ref.watch(notificationsProvider).valueOrNull?.any((n) => !n.read) ?? false,
);
