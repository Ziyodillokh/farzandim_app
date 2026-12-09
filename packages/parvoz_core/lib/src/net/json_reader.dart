// Server JSON'ini qat'iy o'qish: kutilgan maydon yo'q yoki turi boshqa bo'lsa — [ProtocolFailure] (jim `null` emas).

import 'package:parvoz_core/src/net/api_failure.dart';

/// JSON ob'ekti bo'lishi shart bo'lgan qiymat.
Map<String, Object?> jsonObject(Object? value, String what) {
  if (value is Map) return value.map((key, item) => MapEntry('$key', item));
  throw ProtocolFailure('$what: object expected');
}

extension JsonRead on Map<String, Object?> {
  String requireString(String key) {
    final value = this[key];
    if (value is String && value.isNotEmpty) return value;
    throw ProtocolFailure('$key: string expected');
  }

  String? optionalString(String key) {
    final value = this[key];
    return value is String && value.isNotEmpty ? value : null;
  }

  bool requireBool(String key) {
    final value = this[key];
    if (value is bool) return value;
    throw ProtocolFailure('$key: bool expected');
  }

  int requireInt(String key) {
    final value = this[key];
    if (value is int) return value;
    if (value is num && value == value.truncate()) return value.toInt();
    throw ProtocolFailure('$key: int expected');
  }

  /// `null` yoki yo'q — `null`; boshqa tur — [ProtocolFailure].
  int? optionalInt(String key) => this[key] == null ? null : requireInt(key);

  /// ISO 8601 vaqt (`2026-12-09T05:00:00.000Z`) yoki kun (`2026-12-09`).
  DateTime requireDateTime(String key) {
    final value = this[key];
    final parsed = value is String ? DateTime.tryParse(value) : null;
    if (parsed != null) return parsed;
    throw ProtocolFailure('$key: date-time expected');
  }

  DateTime? optionalDateTime(String key) => this[key] == null ? null : requireDateTime(key);

  Map<String, Object?> requireObject(String key) => jsonObject(this[key], key);

  /// Har elementi JSON ob'ekti bo'lgan ro'yxat; [item] uni modelga o'giradi.
  List<T> requireList<T>(String key, T Function(Map<String, Object?> item) item) {
    final value = this[key];
    if (value is! List) throw ProtocolFailure('$key: list expected');
    return List.unmodifiable([for (final element in value) item(jsonObject(element, key))]);
  }

  List<String> stringList(String key) {
    final value = this[key];
    if (value is List && value.every((element) => element is String)) return List.unmodifiable(value.cast<String>());
    throw ProtocolFailure('$key: string list expected');
  }
}
