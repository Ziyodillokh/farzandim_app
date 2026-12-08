// Qayta tasdiq (TZ U62, docs/USTOZ-AUTH-API.md «Qayta tasdiq»): sezgir amaldan oldin ilova PIN / biometrika oynasini ochadi
// ([StepUpPrompt] — ilova beradi), so'ng so'rov refresh imzolaydigan o'sha qurilma kaliti bilan imzolanadi. Server imzoni
// sessiya kaliti bilan tekshiradi — o'g'irlangan access token yolg'iz o'zi bunday amalni bajara olmaydi.

import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/src/auth/nonce.dart';
import 'package:parvoz_core/src/config/server_clock.dart';
import 'package:parvoz_core/src/device/device_key.dart';

/// Tasdiqlanayotgan amal: ilova oynada nima tasdiqlanayotganini ko'rsatishi mumkin.
@immutable
final class StepUpContext {
  const StepUpContext({required this.method, required this.path});

  final String method;

  /// To'liq yo'l, query'siz (masalan `/api/school/cards/<id>/block`).
  final String path;

  @override
  bool operator ==(Object other) => other is StepUpContext && other.method == method && other.path == path;

  @override
  int get hashCode => Object.hash(method, path);

  @override
  String toString() => 'StepUpContext($method $path)';
}

/// Ilova beradi: mahalliy tasdiq (P25d qulfi — PIN yoki kuchli biometrika). `true` — tasdiqlandi, `false` — bekor qilindi.
typedef StepUpPrompt = Future<bool> Function(StepUpContext context);

class StepUpSigner {
  StepUpSigner({required DeviceKey key, required ServerClock clock, Random? random})
    : _key = key,
      _clock = clock,
      _random = random ?? Random.secure();

  /// So'rov sarlavhasi.
  static const header = 'X-Step-Up';
  static const _prefix = 'parvoz-ustoz-step-up/v1';

  final DeviceKey _key;
  final ServerClock _clock;
  final Random _random;

  /// Server tekshiradigan matn (UTF-8, qatorlar orasida `\n`; metod — katta harf).
  @visibleForTesting
  static String canonical(String sessionId, String method, String path, int timestamp, String nonce) =>
      '$_prefix\n$sessionId\n${method.toUpperCase()} $path\n$timestamp\n$nonce';

  /// `X-Step-Up` qiymati: `<timestamp>.<nonce>.<imzo base64>` — har chaqiriqda yangi nonce, vaqt server soati bo'yicha.
  Future<String> sign(String sessionId, String method, String path) async {
    final timestamp = _clock.nowMs();
    final nonce = randomToken(_random);
    final message = Uint8List.fromList(utf8.encode(canonical(sessionId, method, path, timestamp, nonce)));
    final signature = await _key.sign(message);
    return '$timestamp.$nonce.${base64.encode(signature)}';
  }
}
