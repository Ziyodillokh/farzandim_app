// Rahbar e'lonlari (TZ U56, dizayn D08, D09). Shakl — docs/USTOZ-AUTH-API.md «Rahbar: e'lonlar»
// (`LeaderAnnouncementsService`):
// - vasiylarga (`SCHOOL`, `CLASSES`): `stats: { recipients, delivered, read }`, `audienceNames` (sinflar), sukut bo'yicha
//   tanaffusda — `status: SCHEDULED` va `scheduledAt` (Toshkent devor soati "YYYY-MM-DDTHH:mm[:ss]", zonasiz);
// - xodimlarga (`STAFF`): `recipients` (son), har doim `SENT` (push dars paytida keyingi tanaffusni kutadi).

import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Server cheklovlari (`comms.schemas.ts`: `MESSAGE_TITLE_MAX`, `MESSAGE_BODY_MAX`).
const int announcementTitleMax = 120;
const int announcementBodyMax = 1000;

/// Bitta sahifada nechta e'lon (vasiy va xodim e'lonlari birga, yangisi birinchi).
const int announcementPageSize = 30;

enum AnnouncementTarget {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  school('SCHOOL'),
  classes('CLASSES'),
  staff('STAFF');
  // dart format on

  const AnnouncementTarget(this.wire);

  final String wire;

  /// Vasiylarga (ota-onalarga) boradimi.
  bool get toGuardians => this != staff;

  static AnnouncementTarget parse(String value) =>
      values.firstWhere((t) => t.wire == value, orElse: () => throw ProtocolFailure('target: $value'));
}

enum AnnouncementStatus {
  // dart format off
  sent('SENT'),
  scheduled('SCHEDULED');
  // dart format on

  const AnnouncementStatus(this.wire);

  final String wire;

  static AnnouncementStatus parse(String value) =>
      values.firstWhere((s) => s.wire == value, orElse: () => throw ProtocolFailure('status: $value'));
}

final RegExp _wallClock = RegExp(r'^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})');

/// Toshkent devor soati ("2026-12-09T10:55" yoki soniyalari bilan) → lahza. Zona yozilgan ISO vaqt ham qabul qilinadi.
DateTime? parseTashkentWallClock(Object? value) {
  if (value is! String) return null;
  final match = _wallClock.firstMatch(value);
  if (match == null) return null;
  final hasZone = value.endsWith('Z') || RegExp(r'[+-]\d{2}:?\d{2}$').hasMatch(value.substring(match.end));
  if (hasZone) return DateTime.tryParse(value);
  int part(int group) => int.parse(match.group(group)!);
  return DateTime.utc(part(1), part(2), part(3), part(4), part(5)).subtract(tashkentOffset);
}

@immutable
final class AnnouncementStats {
  const AnnouncementStats({required this.recipients, required this.delivered, required this.read});

  factory AnnouncementStats.fromJson(Map<String, Object?> json) => AnnouncementStats(
    recipients: json.requireInt('recipients'),
    delivered: json.requireInt('delivered'),
    read: json.requireInt('read'),
  );

  final int recipients;
  final int delivered;
  final int read;
}

@immutable
final class Announcement {
  const Announcement({
    required this.id,
    required this.target,
    required this.title,
    required this.body,
    required this.urgent,
    required this.status,
    required this.audienceNames,
    required this.includeStudents,
    this.scheduledAt,
    this.sentAt,
    this.authorName,
    this.stats,
    this.recipients,
  });

  factory Announcement.fromJson(Map<String, Object?> json) {
    final status = AnnouncementStatus.parse(json.requireString('status'));
    final scheduledAt = parseTashkentWallClock(json['scheduledAt']);
    if (status == AnnouncementStatus.scheduled && scheduledAt == null) {
      throw const ProtocolFailure('scheduledAt: date-time expected');
    }
    final stats = json['stats'];
    final author = json.optionalString('authorName');
    return Announcement(
      id: json.requireString('id'),
      target: AnnouncementTarget.parse(json.requireString('target')),
      title: json.optionalString('title') ?? '',
      body: json.optionalString('body') ?? '',
      urgent: json['urgent'] == true,
      status: status,
      scheduledAt: scheduledAt,
      sentAt: json.optionalDateTime('sentAt'),
      // «—» — server muallifni topolmadi (o'chirilgan hisob).
      authorName: author == '—' ? null : author,
      audienceNames: json['audienceNames'] == null ? const [] : json.stringList('audienceNames'),
      includeStudents: json['includeStudents'] == true,
      stats: stats == null ? null : AnnouncementStats.fromJson(jsonObject(stats, 'stats')),
      recipients: json.optionalInt('recipients'),
    );
  }

  final String id;
  final AnnouncementTarget target;
  final String title;
  final String body;
  final bool urgent;
  final AnnouncementStatus status;

  /// Rejalashtirilgan bo'lsa — qachon ketadi.
  final DateTime? scheduledAt;
  final DateTime? sentAt;
  final String? authorName;

  /// Sinflar nomi (`CLASSES`).
  final List<String> audienceNames;
  final bool includeStudents;

  /// Vasiy e'loni: oluvchilar, yetkazildi, o'qidi.
  final AnnouncementStats? stats;

  /// Xodim e'loni: oluvchilar soni.
  final int? recipients;

  bool get isScheduled => status == AnnouncementStatus.scheduled;

  /// Ro'yxatdagi vaqt: yuborilgan yoki rejalashtirilgan lahza.
  DateTime? get at => sentAt ?? scheduledAt;

  int? get recipientCount => stats?.recipients ?? recipients;
}

/// `GET /leader/announcements`.
LeaderPage<Announcement> announcementPage(Map<String, Object?> json) =>
    LeaderPage.fromJson(json, Announcement.fromJson);

/// Yangi e'lon (`POST /leader/announcements`). Sinflar faqat `CLASSES` da, o'quvchilar ilovasi faqat vasiylarga.
@immutable
final class AnnouncementDraft {
  const AnnouncementDraft({
    required this.target,
    required this.title,
    required this.body,
    this.classIds = const [],
    this.includeStudents = false,
    this.urgent = false,
  });

  final AnnouncementTarget target;
  final List<String> classIds;
  final bool includeStudents;
  final String title;
  final String body;
  final bool urgent;

  Map<String, Object?> toJson() => {
    'target': target.wire,
    if (target == AnnouncementTarget.classes) 'classIds': classIds,
    if (target.toGuardians) 'includeStudents': includeStudents,
    'title': title,
    'body': body,
    'urgent': urgent,
  };

  /// Bir xil tana — bir xil e'lon (qayta urinishda o'sha `Idempotency-Key` ishlatiladi).
  @override
  bool operator ==(Object other) =>
      other is AnnouncementDraft &&
      other.target == target &&
      listEquals(other.classIds, classIds) &&
      other.includeStudents == includeStudents &&
      other.title == title &&
      other.body == body &&
      other.urgent == urgent;

  @override
  int get hashCode => Object.hash(target, Object.hashAll(classIds), includeStudents, title, body, urgent);
}
