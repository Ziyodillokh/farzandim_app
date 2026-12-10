// Sokin soatlar (TZ U41, dizayn D19 «Sozlamalar»): maktab siyosati (faqat ko'rish) va xodimning o'z sozlamasi. Shakl —
// backend `GET/PUT /school/me/notify-prefs` (`notify-policy.ts`): PUT butun sozlamani almashtiradi, shu sababli
// o'zgartirilmagan qismlar (o'z sokin oynasi) ham qayta yuboriladi.

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

@immutable
final class NotifySettings {
  const NotifySettings({
    required this.schoolFrom,
    required this.schoolTo,
    required this.quietSunday,
    required this.quietHolidays,
    required this.urgentDuringQuiet,
    this.ownFrom,
    this.ownTo,
  });

  factory NotifySettings.fromJson(Map<String, Object?> json) {
    final school = json.requireObject('school');
    final prefs = json['prefs'] is Map ? json.requireObject('prefs') : const <String, Object?>{};
    final ownFrom = prefs.optionalString('quietFrom');
    final ownTo = prefs.optionalString('quietTo');
    final hasOwn = ownFrom != null && ownTo != null;
    return NotifySettings(
      schoolFrom: school.requireString('quietFrom'),
      schoolTo: school.requireString('quietTo'),
      quietSunday: school['quietSunday'] == true,
      quietHolidays: school['quietHolidays'] == true,
      ownFrom: hasOwn ? ownFrom : null,
      ownTo: hasOwn ? ownTo : null,
      urgentDuringQuiet: prefs['urgentDuringQuiet'] == true,
    );
  }

  /// Maktab sokin oynasi, `HH:mm` (tun yarmidan o'tishi mumkin).
  final String schoolFrom;
  final String schoolTo;
  final bool quietSunday;
  final bool quietHolidays;

  /// Xodim qo'shgan sokin oyna (maktabnikini qisqartirmaydi, faqat qo'shadi).
  final String? ownFrom;
  final String? ownTo;

  /// Sokin vaqtda ham shoshilinch (NOW) bildirishnomalar kelsinmi.
  final bool urgentDuringQuiet;

  NotifySettings copyWith({required bool urgentDuringQuiet}) => NotifySettings(
    schoolFrom: schoolFrom,
    schoolTo: schoolTo,
    quietSunday: quietSunday,
    quietHolidays: quietHolidays,
    ownFrom: ownFrom,
    ownTo: ownTo,
    urgentDuringQuiet: urgentDuringQuiet,
  );

  /// PUT tanasi — o'z sozlamasi to'liq (o'z oynasi bo'lmasa — yuborilmaydi).
  Map<String, Object?> toPrefsJson() => {
    'quietFrom': ?ownFrom,
    'quietTo': ?ownTo,
    'urgentDuringQuiet': urgentDuringQuiet,
  };
}
