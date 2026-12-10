// Audit jurnali (TZ U61, dizayn D18): telefon va paneldagi har amal, kanali bilan. Shakl — backend `toLeaderAuditEntry`:
// oldin / keyin nusxalari, sessiya va xodim id'si telefonga chiqmaydi. «Ustoz kafolati»: oddiy xodim — ismi emas, roli
// (server shunday beradi); xodim bo'yicha filtr va qidiruv yo'q.

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Qayerdan qilingan. Eski yozuvlarda yo'q — [unknown].
enum AuditChannel {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  mobile('MOBILE'),
  panel('PANEL'),
  system('SYSTEM'),
  unknown('');
  // dart format on

  const AuditChannel(this.wire);

  final String wire;

  static AuditChannel parse(Object? value) =>
      values.firstWhere((channel) => channel != unknown && channel.wire == value, orElse: () => unknown);
}

/// Jurnal filtri (D18, tartibi dizayn bo'yicha): hammasi, «Sezgir» (yuqori xavfli amallar — ro'yxati serverda,
/// `?sensitive=true`) va kanal bo'yicha.
enum AuditFilter {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  all(null),
  sensitive(null),
  mobile(AuditChannel.mobile),
  panel(AuditChannel.panel),
  system(AuditChannel.system);
  // dart format on

  const AuditFilter(this.channel);

  /// Kanal filtri; `null` — barcha kanallar.
  final AuditChannel? channel;

  bool get isSensitive => this == sensitive;
}

@immutable
final class AuditEntry {
  const AuditEntry({
    required this.id,
    required this.at,
    required this.actorName,
    required this.module,
    required this.summary,
    required this.channel,
  });

  factory AuditEntry.fromJson(Map<String, Object?> json) => AuditEntry(
    id: json.requireString('id'),
    at: json.requireDateTime('at'),
    actorName: json.optionalString('actorName') ?? '',
    module: json.optionalString('module') ?? '',
    summary: json.optionalString('summary') ?? json.optionalString('action') ?? '',
    channel: AuditChannel.parse(json['channel']),
  );

  final String id;
  final DateTime at;

  /// Rahbar va tizim — ism; oddiy xodim — roli («O'qituvchi»).
  final String actorName;

  /// `MESSAGES`, `ATTENDANCE`, `STUDENTS`, …
  final String module;
  final String summary;
  final AuditChannel channel;
}
