// Refresh imzosi (TZ U03, docs/USTOZ-AUTH-API.md): har urinishda yangi nonce va server soati bo'yicha vaqt. Ishlatilgan
// nonce serverda `REPLAY` oladi — shuning uchun imzo hech qachon qayta ishlatilmaydi.

import 'dart:convert';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/src/auth/session_store.dart';
import 'package:parvoz_core/src/config/server_clock.dart';
import 'package:parvoz_core/src/device/device_key.dart';

@immutable
final class SignedRefresh {
  const SignedRefresh({
    required this.refreshToken,
    required this.timestamp,
    required this.nonce,
    required this.signature,
  });

  final String refreshToken;
  final int timestamp;
  final String nonce;

  /// base64 (DER).
  final String signature;

  Map<String, Object?> toJson() => {
    'refreshToken': refreshToken,
    'timestamp': timestamp,
    'nonce': nonce,
    'signature': signature,
  };
}

class RefreshSigner {
  RefreshSigner({required DeviceKey key, required ServerClock clock, Random? random})
    : _key = key,
      _clock = clock,
      _random = random ?? Random.secure();

  static const _prefix = 'parvoz-ustoz-refresh/v1';
  static const _nonceAlphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  /// Server 16–64 belgini qabul qiladi; 22 belgi ≈ 132 bit tasodif.
  static const _nonceLength = 22;

  final DeviceKey _key;
  final ServerClock _clock;
  final Random _random;

  /// Server tekshiradigan matn (UTF-8, qatorlar orasida `\n`).
  @visibleForTesting
  static String canonical(String sessionId, int timestamp, String nonce) => '$_prefix\n$sessionId\n$timestamp\n$nonce';

  Future<SignedRefresh> sign(StoredSession session) async {
    final timestamp = _clock.nowMs();
    final nonce = String.fromCharCodes(
      List.generate(_nonceLength, (_) => _nonceAlphabet.codeUnitAt(_random.nextInt(_nonceAlphabet.length))),
    );
    final message = Uint8List.fromList(utf8.encode(canonical(session.sessionId, timestamp, nonce)));
    final signature = await _key.sign(message);
    return SignedRefresh(
      refreshToken: session.refreshToken,
      timestamp: timestamp,
      nonce: nonce,
      signature: base64.encode(signature),
    );
  }
}
