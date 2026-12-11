// «Eslatmalar · N faol» (TZ U57, dizayn D10) — `GET /school/leader/reminders`: yoqilgan va hali yuborilishi kutilayotgan
// eslatmalar, eng yaqini birinchi. Telefonda faqat ko'rish; yaratish va tahrirlash — Maktab panelida.

import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Server `REMINDER_KINDS`; noma'lumi — e'lon.
enum ReminderKind { meeting, exam, event, holiday, announcement, scheduleChange }

/// Server `REMINDER_REPEATS`.
enum ReminderRepeat { none, weekly, monthly }

/// Kimga: butun maktab, sinflar yoki tanlangan vasiylar.
enum ReminderAudience { school, classes, guardians }

@immutable
final class LeaderReminder {
  const LeaderReminder({
    required this.id,
    required this.kind,
    required this.title,
    required this.body,
    required this.nextAt,
    required this.repeat,
    required this.audience,
    required this.audienceNames,
    required this.recipients,
  });

  factory LeaderReminder.fromJson(Map<String, Object?> json) => LeaderReminder(
    id: json.requireString('id'),
    kind: enumFromWire(ReminderKind.values, json['kind']) ?? ReminderKind.announcement,
    title: json['title'] is String ? json['title']! as String : '',
    body: json['body'] is String ? json['body']! as String : '',
    nextAt: json.requireString('nextAt'),
    repeat: enumFromWire(ReminderRepeat.values, json['repeat']) ?? ReminderRepeat.none,
    audience: enumFromWire(ReminderAudience.values, json['audienceKind']) ?? ReminderAudience.school,
    audienceNames: json['audienceNames'] is List ? json.stringList('audienceNames') : const [],
    recipients: json.optionalInt('recipients') ?? 0,
  );

  final String id;
  final ReminderKind kind;
  final String title;
  final String body;

  /// Keyingi yuborilish — Toshkent devor soati `YYYY-MM-DDTHH:MM:SS`.
  final String nextAt;
  final ReminderRepeat repeat;
  final ReminderAudience audience;

  /// Sinflar nomi (sinflarga yuborilganda); boshqa holatda bo'sh.
  final List<String> audienceNames;

  /// Yetadigan vasiylar soni.
  final int recipients;
}

/// Ro'yxat va jami soni (plitkadagi «N faol»).
@immutable
final class ReminderList {
  const ReminderList({required this.items, required this.total});

  factory ReminderList.fromJson(Map<String, Object?> json) {
    final items = lenientList(json, 'items', LeaderReminder.fromJson);
    final pagination = json['pagination'];
    final total = pagination is Map ? jsonObject(pagination, 'pagination').optionalInt('total') : null;
    return ReminderList(items: items, total: total ?? items.length);
  }

  final List<LeaderReminder> items;
  final int total;
}
