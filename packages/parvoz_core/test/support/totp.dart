// Kontrakt testi uchun TOTP (RFC 6238, serverdagi speakeasy bilan bir xil: HMAC-SHA1, 30 s qadam, 6 raqam, base32 sir) —
// rahbar sessiyasi 2FA bilan ochiladi (TZ U52).

import 'dart:typed_data';

import 'package:pointycastle/export.dart';

const _base32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/// [step] — `unix soniya ~/ 30`.
String totpCode(String base32Secret, int step) {
  final key = _decodeBase32(base32Secret);
  final counter = ByteData(8)..setUint64(0, step);
  final mac = HMac(SHA1Digest(), 64)..init(KeyParameter(key));
  final hash = mac.process(counter.buffer.asUint8List());
  final offset = hash.last & 0x0f;
  final binary = ((hash[offset] & 0x7f) << 24) | (hash[offset + 1] << 16) | (hash[offset + 2] << 8) | hash[offset + 3];
  return (binary % 1000000).toString().padLeft(6, '0');
}

int currentTotpStep() => DateTime.now().millisecondsSinceEpoch ~/ 30000;

Uint8List _decodeBase32(String input) {
  final clean = input.toUpperCase().replaceAll(RegExp('[^A-Z2-7]'), '');
  final out = <int>[];
  var buffer = 0;
  var bits = 0;
  for (final char in clean.split('')) {
    buffer = (buffer << 5) | _base32.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.add((buffer >> bits) & 0xff);
    }
  }
  return Uint8List.fromList(out);
}
