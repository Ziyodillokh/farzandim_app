// Ilova qulfi yozuvi (TZ U04). Xavfsiz omborda (Keychain / Keystore) — sessiya bilan bir xil himoya. Sessiya tugaganda
// tozalash qadami (`registerAppWipeSteps`) uni o'chiradi.
//
// Sessiya bor, lekin yozuv yo'q yoki buzilgan — xavfsiz tomonga: telefon tozalanadi (yozuv yo'qolishi qulfni chetlab
// o'tish yo'li bo'lmasin). Shuning uchun yangi ulanishda avval «PIN kutilmoqda» belgisi yoziladi.

import 'dart:convert';

import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

sealed class LockEntry {
  const LockEntry();

  /// Buzilgan yoki boshqa versiyadagi yozuv — [FormatException].
  factory LockEntry.fromJson(Map<String, Object?> json) {
    if (json['v'] != 1) throw const FormatException('lock record version');
    return json['pending'] == true ? const PendingPin() : LockRecord.fromJson(json);
  }

  Map<String, Object?> toJson();
}

/// Yangi ulanish: PIN hali o'rnatilmagan (ilova shu orada yopilsa, qayta ochilganda PIN o'rnatish davom etadi).
final class PendingPin extends LockEntry {
  const PendingPin();

  @override
  Map<String, Object?> toJson() => {'v': 1, 'pending': true};
}

@immutable
final class LockRecord extends LockEntry {
  const LockRecord({
    required this.salt,
    required this.hash,
    required this.iterations,
    this.failures = 0,
    this.biometrics = false,
  });

  factory LockRecord.fromJson(Map<String, Object?> json) {
    final salt = json['salt'];
    final hash = json['hash'];
    final iterations = json['iterations'];
    final failures = json['failures'];
    final biometrics = json['biometrics'] ?? false;
    if (salt is! String || hash is! String || iterations is! int || failures is! int || biometrics is! bool) {
      throw const FormatException('lock record');
    }
    final record = LockRecord(
      salt: base64Decode(salt),
      hash: base64Decode(hash),
      iterations: iterations,
      failures: failures,
      biometrics: biometrics,
    );
    // O'zgartirilgan yozuv: 0 / juda katta iteratsiya (xato yoki osilish), manfiy hisoblagich, boshqa uzunlik.
    if (record.salt.length != PinHasher.saltLength ||
        record.hash.length != PinHasher.hashLength ||
        iterations < 1 ||
        iterations > PinHasher.maxIterations ||
        failures < 0) {
      throw const FormatException('lock record values');
    }
    return record;
  }

  final Uint8List salt;
  final Uint8List hash;
  final int iterations;

  /// Ketma-ket xato PIN'lar — ilova yopib ochilsa ham saqlanadi (urinishni qayta boshlab bo'lmaydi).
  final int failures;

  /// Kuchli biometriya yoqilgan (kalit `parvoz_core` da — `BiometricGate`).
  final bool biometrics;

  LockRecord withFailures(int value) =>
      LockRecord(salt: salt, hash: hash, iterations: iterations, failures: value, biometrics: biometrics);

  LockRecord withBiometrics({required bool enabled}) =>
      LockRecord(salt: salt, hash: hash, iterations: iterations, failures: failures, biometrics: enabled);

  @override
  Map<String, Object?> toJson() => {
    'v': 1,
    'salt': base64Encode(salt),
    'hash': base64Encode(hash),
    'iterations': iterations,
    'failures': failures,
    'biometrics': biometrics,
  };
}

abstract interface class LockStore {
  /// Yozuv yo'q — `null`. Buzilgan — [FormatException]; o'qib bo'lmasa — boshqa istisno (qulf ochilmaydi).
  Future<LockEntry?> read();

  Future<void> write(LockEntry entry);

  Future<void> clear();
}

class SecureLockStore implements LockStore {
  SecureLockStore({FlutterSecureStorage? storage}) : _storage = storage ?? _defaultStorage;

  static const _key = 'ustoz.lock.v1';

  /// Sessiya ombori (`SecureSessionStore`) bilan bir xil: faqat shu telefonda, birinchi qulf ochilgandan keyin.
  static const _defaultStorage = FlutterSecureStorage(
    iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device),
  );

  final FlutterSecureStorage _storage;

  @override
  Future<LockEntry?> read() async {
    final raw = await _storage.read(key: _key);
    if (raw == null) return null;
    final json = jsonDecode(raw);
    if (json is! Map<String, Object?>) throw const FormatException('lock record');
    return LockEntry.fromJson(json);
  }

  @override
  Future<void> write(LockEntry entry) => _storage.write(key: _key, value: jsonEncode(entry.toJson()));

  @override
  Future<void> clear() => _storage.delete(key: _key);
}
