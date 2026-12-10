// O'quvchi kartasi (TZ U59, dizayn D15) — `GET /school/leader/students/:id`: kartalar (avval faollari) va vasiylar. Chip
// UID, taklif kodi va o'quvchi tarixi telefonga kelmaydi. Kartani bloklash — `POST /school/cards/:id/block`.

import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart' show GuardianRelation;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Server `SchoolCardStatus`. Noma'lum qiymat — bloklangan deb olinadi (karta ishlamaydi deb ko'rsatish xavfsizroq).
enum CardStatus { active, lost, blocked }

/// Bloklash sababi (D15) — bir bosishda. «Singan» serverda `BLOCKED` + izoh.
enum CardBlockChoice {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  lost('LOST', null),
  broken('BLOCKED', 'Singan'),
  other('BLOCKED', null);
  // dart format on

  const CardBlockChoice(this.reason, this.note);

  final String reason;
  final String? note;

  Map<String, Object?> toJson() => {'reason': reason, 'note': ?note};
}

@immutable
final class StudentCardInfo {
  const StudentCardInfo({
    required this.id,
    required this.number,
    required this.status,
    this.blockedAt,
    this.blockedReason,
  });

  factory StudentCardInfo.fromJson(Map<String, Object?> json) => StudentCardInfo(
    id: json.requireString('id'),
    number: json.requireString('number'),
    status: enumFromWire(CardStatus.values, json['status']) ?? CardStatus.blocked,
    blockedAt: json.optionalDateTime('blockedAt'),
    blockedReason: json.optionalString('blockedReason'),
  );

  final String id;

  /// Kartaga bosilgan 10 xonali raqam.
  final String number;
  final CardStatus status;
  final DateTime? blockedAt;

  /// Bloklagan xodim izohi; izohsiz bo'lsa — server sabab kodini yozadi (`LOST`, `BLOCKED`).
  final String? blockedReason;

  bool get isActive => status == CardStatus.active;
}

@immutable
final class StudentGuardian {
  const StudentGuardian({required this.id, required this.fullName, required this.relation, required this.phone});

  factory StudentGuardian.fromJson(Map<String, Object?> json) => StudentGuardian(
    id: json.requireString('id'),
    fullName: json['fullName'] is String ? json['fullName']! as String : '',
    relation: GuardianRelation.parse(json.optionalString('relation')),
    phone: json['phone'] is String ? json['phone']! as String : '',
  );

  final String id;
  final String fullName;
  final GuardianRelation relation;
  final String phone;
}

@immutable
final class LeaderStudent {
  const LeaderStudent({
    required this.id,
    required this.fullName,
    required this.cards,
    required this.guardians,
    this.className,
  });

  factory LeaderStudent.fromJson(Map<String, Object?> json) => LeaderStudent(
    id: json.requireString('id'),
    fullName: json['fullName'] is String ? json['fullName']! as String : '',
    className: json.optionalString('className'),
    cards: lenientList(json, 'cards', StudentCardInfo.fromJson),
    guardians: lenientList(json, 'guardians', StudentGuardian.fromJson),
  );

  final String id;
  final String fullName;
  final String? className;
  final List<StudentCardInfo> cards;
  final List<StudentGuardian> guardians;

  /// Bloklanadigan karta (server faollarini birinchi beradi).
  StudentCardInfo? get activeCard => cards.where((card) => card.isActive).firstOrNull;
}
