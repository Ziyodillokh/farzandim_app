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
}
