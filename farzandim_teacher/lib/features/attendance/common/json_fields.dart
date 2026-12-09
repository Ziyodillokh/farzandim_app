// Server JSON'ini qat'iy o'qish (davomat bo'limi): kutilgan maydon yo'q yoki turi boshqa bo'lsa — [ProtocolFailure]
// (jim `null` emas). `parvoz_core` o'z o'quvchisini eksport qilmaydi (`src/` ga kirish taqiqlangan) — shu bo'lim uchun
// kichik nusxa. Ixtiyoriy maydon: `null` yoki yo'q — `null`; boshqa turdagi qiymat — baribir xato.

import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:parvoz_core/parvoz_core.dart';

final RegExp _dayKey = RegExp(r'^\d{4}-\d{2}-\d{2}$');
final RegExp _hhmm = RegExp(r'^([01]\d|2[0-3]):[0-5]\d$');

/// JSON ob'ekti bo'lishi shart bo'lgan qiymat.
Map<String, Object?> jsonMap(Object? value, String what) {
  if (value is Map) return value.map((key, item) => MapEntry('$key', item));
  throw ProtocolFailure('$what: object expected');
}

/// Har bir elementi ob'ekt bo'lgan ro'yxat — [parse] bilan o'giriladi (o'zgarmas ro'yxat).
List<T> jsonItems<T>(Object? value, String what, T Function(Map<String, Object?> json) parse) {
  if (value is! List) throw ProtocolFailure('$what: list expected');
  return List.unmodifiable(value.map((item) => parse(jsonMap(item, what))));
}

extension JsonFields on Map<String, Object?> {
  /// Bo'sh bo'lmagan satr.
  String text(String key) {
    final value = this[key];
    if (value is String && value.isNotEmpty) return value;
    throw ProtocolFailure('$key: string expected');
  }

  /// Satr, bo'sh ham bo'lishi mumkin (masalan, sinfsiz o'quvchining `classId: ''`).
  String textOrEmpty(String key) {
    final value = this[key];
    if (value is String) return value;
    throw ProtocolFailure('$key: string expected');
  }

  /// `null`, yo'q yoki bo'sh satr — `null`.
  String? optionalText(String key) {
    final value = this[key];
    if (value == null) return null;
    if (value is String) return value.isEmpty ? null : value;
    throw ProtocolFailure('$key: string or null expected');
  }

  bool flag(String key) {
    final value = this[key];
    if (value is bool) return value;
    throw ProtocolFailure('$key: bool expected');
  }

  int integer(String key) {
    final value = this[key];
    if (value is int) return value;
    if (value is num && value == value.truncate()) return value.toInt();
    throw ProtocolFailure('$key: int expected');
  }

  /// ISO-8601 vaqt (`2026-12-09T03:05:00.000Z`).
  DateTime instant(String key) {
    final value = this[key];
    final parsed = value is String ? DateTime.tryParse(value) : null;
    if (parsed != null) return parsed;
    throw ProtocolFailure('$key: ISO time expected');
  }

  DateTime? optionalInstant(String key) => this[key] == null ? null : instant(key);

  /// Maktab kuni `YYYY-MM-DD` (Toshkent).
  String dayKey(String key) {
    final value = this[key];
    if (value is String && _dayKey.hasMatch(value)) return value;
    throw ProtocolFailure('$key: YYYY-MM-DD expected');
  }

  /// Soat `HH:MM` (Toshkent).
  String hhmm(String key) {
    final value = this[key];
    if (value is String && _hhmm.hasMatch(value)) return value;
    throw ProtocolFailure('$key: HH:MM expected');
  }

  String? optionalHhmm(String key) => this[key] == null ? null : hhmm(key);

  /// Server enum qiymati (`LEFT_EARLY`); noma'lum qiymat — xato.
  T wireEnum<T extends Enum>(String key, List<T> values) {
    final value = enumFromWire(values, this[key]);
    if (value != null) return value;
    throw ProtocolFailure('$key: unknown value ${this[key]}');
  }

  T? optionalWireEnum<T extends Enum>(String key, List<T> values) => this[key] == null ? null : wireEnum(key, values);

  /// Satrlar ro'yxati (masalan `permissions`).
  List<String> texts(String key) {
    final value = this[key];
    if (value is List && value.every((item) => item is String)) return List.unmodifiable(value.cast<String>());
    throw ProtocolFailure('$key: string list expected');
  }
}
