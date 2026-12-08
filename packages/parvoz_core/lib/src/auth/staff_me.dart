// `/auth/me` (docs/USTOZ-AUTH-API.md): kim kirgan, qaysi maktab, telefondagi ruxsatlar va qobiqlar. `shells` faqat telefonda
// keladi (TZ U52): `TEACHER` — dars yuklamasi yoki rahbarlik bor, `LEADER` — 2FA bilan ochilgan rahbar sessiyasi; ikkalasi
// bo'lsa — rejim almashtirgich. Vakolat o'zgarsa keyingi `/me` da yangilanadi.

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/src/net/json_reader.dart';

/// Ilova ochadigan qobiq. Noma'lum qiymat (yangi server, eski ilova) e'tiborsiz qoldiriladi.
enum AppShell { teacher, leader }

@immutable
final class StaffMe {
  const StaffMe({
    required this.staffId,
    required this.fullName,
    required this.role,
    required this.schoolName,
    required this.schoolCode,
    required this.permissions,
    required this.shells,
    this.position,
    this.mustChangePassword = false,
    this.totpEnabled = false,
  });

  /// Buzuq javob (shartnoma buzilgan) — `ProtocolFailure`.
  factory StaffMe.fromJson(Map<String, Object?> json) {
    final staff = jsonObject(json['staff'], 'me.staff');
    final school = jsonObject(json['school'], 'me.school');
    return StaffMe(
      staffId: staff.requireString('id'),
      fullName: staff.requireString('fullName'),
      role: staff.requireString('role'),
      position: staff.optionalString('position'),
      schoolName: school.requireString('name'),
      schoolCode: school.requireString('code'),
      permissions: _strings(json['permissions']).toSet(),
      shells: _strings(json['shells']).map(_shell).nonNulls.toSet(),
      mustChangePassword: json['mustChangePassword'] == true,
      totpEnabled: json['totpEnabled'] == true,
    );
  }

  final String staffId;
  final String fullName;

  /// `DIRECTOR`, `ADMIN`, `HOMEROOM`, `TEACHER`, …
  final String role;
  final String? position;
  final String schoolName;
  final String schoolCode;

  /// Telefondagi ruxsatlar (rahbar sessiyasida — rahbar to'plami). Tez amallar shundan chiqariladi.
  final Set<String> permissions;
  final Set<AppShell> shells;
  final bool mustChangePassword;
  final bool totpEnabled;

  bool get isLeader => shells.contains(AppShell.leader);
  bool get isTeacher => shells.contains(AppShell.teacher);

  bool can(String permission) => permissions.contains(permission);

  static List<String> _strings(Object? value) => value is List ? value.whereType<String>().toList() : const [];

  static AppShell? _shell(String value) => switch (value) {
    'TEACHER' => AppShell.teacher,
    'LEADER' => AppShell.leader,
    _ => null,
  };
}
