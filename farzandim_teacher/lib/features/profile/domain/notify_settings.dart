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

  bool get hasOwnWindow => ownFrom != null && ownTo != null;

  /// «Shoshilinch» o'zgaradi, o'z oynasi saqlanadi (PUT butunicha almashtiradi).
  NotifySettings copyWith({required bool urgentDuringQuiet}) => NotifySettings(
    schoolFrom: schoolFrom,
    schoolTo: schoolTo,
    quietSunday: quietSunday,
    quietHolidays: quietHolidays,
    ownFrom: ownFrom,
    ownTo: ownTo,
    urgentDuringQuiet: urgentDuringQuiet,
  );

  /// O'z oynasi o'zgaradi ([window] `null` — olib tashlanadi), «Shoshilinch» saqlanadi.
  NotifySettings withOwnWindow(QuietWindow? window) => NotifySettings(
    schoolFrom: schoolFrom,
    schoolTo: schoolTo,
    quietSunday: quietSunday,
    quietHolidays: quietHolidays,
    ownFrom: window?.from,
    ownTo: window?.to,
    urgentDuringQuiet: urgentDuringQuiet,
  );

  /// PUT tanasi — o'z sozlamasi to'liq (o'z oynasi bo'lmasa — yuborilmaydi).
  Map<String, Object?> toPrefsJson() => {
    'quietFrom': ?ownFrom,
    'quietTo': ?ownTo,
    'urgentDuringQuiet': urgentDuringQuiet,
  };
}

/// Sokin oyna, `HH:mm`; `from` > `to` — tun yarmidan o'tadi (21:00–07:00).
typedef QuietWindow = ({String from, String to});

/// Server qoidasi (`hhmmSchema`): 00:00–23:59, ikki xonali.
final RegExp _hhmm = RegExp(r'^([01]\d|2[0-3]):[0-5]\d$');

bool isValidHhmm(String value) => _hhmm.hasMatch(value);

/// Oyna xatosi (server `notifyPrefsInputSchema` bilan bir xil): vaqt ko'rinishi va boshlanishi ≠ tugashi; to'g'ri — `null`.
String? quietWindowError(QuietWindow window) {
  if (!isValidHhmm(window.from) || !isValidHhmm(window.to)) return "Vaqtni SS:DD ko'rinishida kiriting (00:00–23:59).";
  if (window.from == window.to) return "Boshlanishi va tugashi bir xil bo'lmasin.";
  return null;
}

/// Kun ichidagi daqiqa → «07:05».
String hhmmOf(int minuteOfDay) {
  final minute = minuteOfDay % _dayMinutes;
  String two(int value) => value.toString().padLeft(2, '0');
  return '${two(minute ~/ 60)}:${two(minute % 60)}';
}

/// «07:05» → 425; buzuq qiymat — `null`.
int? minuteOfDay(String hhmm) {
  if (!isValidHhmm(hhmm)) return null;
  return int.parse(hhmm.substring(0, 2)) * 60 + int.parse(hhmm.substring(3));
}

const int _dayMinutes = 24 * 60;

/// Oyna tun yarmidan o'tadimi (21:00–07:00).
bool crossesMidnight(QuietWindow window) {
  final (from, to) = (minuteOfDay(window.from), minuteOfDay(window.to));
  return from != null && to != null && from > to;
}
