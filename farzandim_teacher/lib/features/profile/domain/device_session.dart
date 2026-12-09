// «Qurilmalarim» (TZ U06) qatori: xodimning faol sessiyasi — telefon (ilova) yoki brauzer (Maktab paneli). Sir, kalit va
// IP server javobida yo'q.

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

@immutable
final class DeviceSession {
  const DeviceSession({
    required this.id,
    required this.isMobile,
    required this.title,
    required this.lastUsedAt,
    required this.isCurrent,
    this.appVersion,
  });

  factory DeviceSession.fromJson(Map<String, Object?> json) {
    final id = json['id'];
    final lastUsedAt = DateTime.tryParse('${json['lastUsedAt']}');
    if (id is! String || id.isEmpty || lastUsedAt == null) throw const ProtocolFailure('device session');
    final isMobile = json['channel'] == 'MOBILE';
    final name = json['deviceName'];
    return DeviceSession(
      id: id,
      isMobile: isMobile,
      title: name is String && name.trim().isNotEmpty ? name.trim() : (isMobile ? 'Telefon' : 'Brauzer'),
      lastUsedAt: lastUsedAt,
      isCurrent: json['current'] == true,
      appVersion: json['appVersion'] is String ? json['appVersion']! as String : null,
    );
  }

  final String id;

  /// `true` — «Parvoz Employees» ilovasi; `false` — Maktab paneli (brauzer).
  final bool isMobile;
  final String title;
  final DateTime lastUsedAt;

  /// Shu telefonning o'z sessiyasi — uni «Chiqish» yopadi, ro'yxatdan chiqarilmaydi.
  final bool isCurrent;
  final String? appVersion;
}
