// Ilova qulfining PIN kodi (TZ U04): telefonda faqat tuzli PBKDF2-HMAC-SHA256 xeshi saqlanadi, PIN o'zi hech qayerga
// yozilmaydi. Hisoblash alohida isolate'da — UI qotmaydi.

import 'dart:convert';
import 'dart:isolate';
import 'dart:math';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';

/// PIN qoidalari: 6 raqam; hamma raqami bir xil yoki ketma-ket (123456, 987654) PIN qabul qilinmaydi.
abstract final class PinPolicy {
  static const length = 6;

  /// Shuncha xato PIN — telefon tozalanadi, sessiya serverda yopiladi.
  static const maxFailures = 10;

  static final _digits = RegExp(r'^\d{6}$');

  static bool isWellFormed(String pin) => _digits.hasMatch(pin);

  /// Oson topiladigan PIN: bir xil raqamlar yoki +1 / -1 qadamli ketma-ketlik.
  static bool isWeak(String pin) {
    if (!isWellFormed(pin)) return true;
    final digits = pin.codeUnits.map((unit) => unit - 0x30).toList();
    bool steps(int delta) =>
        [for (var i = 1; i < digits.length; i++) digits[i] - digits[i - 1]].every((d) => d == delta);
    return steps(0) || steps(1) || steps(-1);
  }
}

/// Og'ir hisobni qayerda bajarish (ilovada — alohida isolate; testlarda — shu yerning o'zida).
typedef HashRunner = Future<Uint8List> Function(Uint8List Function() work);

Future<Uint8List> _inIsolate(Uint8List Function() work) => Isolate.run(work);

/// PIN xeshi. `iterations` va `run` — testlarda kichik qiymat va sinxron bajarish.
class PinHasher {
  const PinHasher({this.iterations = defaultIterations, HashRunner run = _inIsolate}) : _run = run;

  /// Telefonda ~0,3–0,6 s (isolate'da). Ochiq aytamiz: 10^6 variantli PIN'ni xeshdan oflayn topish har qanday
  /// iteratsiyada arzon — asosiy himoya xesh va hisoblagichning Keychain / Keystore ichida turishi (ularga yetish uchun
  /// telefonni root / jailbreak qilish kerak) va 10 urinish chegarasi. Xeshni qurilmaning chiqarilmaydigan kalitiga
  /// bog'lash — kuchli biometriya bilan birga (P25d-2) ko'rib chiqiladi.
  static const defaultIterations = 100000;

  /// Ombordagi yozuvda bundan katta qiymat — buzilgan yozuv (osilib qolish hujumi).
  static const maxIterations = 2000000;
  static const saltLength = 16;
  static const hashLength = 32;

  final int iterations;
  final HashRunner _run;

  Uint8List newSalt() {
    final random = Random.secure();
    return Uint8List.fromList(List<int>.generate(saltLength, (_) => random.nextInt(256)));
  }

  Future<Uint8List> hash(String pin, Uint8List salt, {int? iterations}) {
    final rounds = iterations ?? this.iterations;
    final password = utf8.encode(pin);
    return _run(() => pbkdf2HmacSha256(password, salt, rounds, hashLength));
  }
}

/// PBKDF2 (RFC 8018), PRF — HMAC-SHA256.
Uint8List pbkdf2HmacSha256(List<int> password, List<int> salt, int iterations, int length) {
  if (iterations < 1 || length < 1) throw ArgumentError('iterations and length must be positive');
  final hmac = Hmac(sha256, password);
  final output = BytesBuilder(copy: false);
  for (var block = 1; output.length < length; block++) {
    final blockIndex = Uint8List(4)..buffer.asByteData().setUint32(0, block);
    var u = hmac.convert([...salt, ...blockIndex]).bytes;
    final t = Uint8List.fromList(u);
    for (var i = 1; i < iterations; i++) {
      u = hmac.convert(u).bytes;
      for (var j = 0; j < t.length; j++) {
        t[j] ^= u[j];
      }
    }
    output.add(t);
  }
  return Uint8List.sublistView(output.takeBytes(), 0, length);
}

/// Vaqti teng taqqoslash — qancha bayt mos kelgani javob vaqtidan bilinmaydi.
bool constantTimeEquals(List<int> a, List<int> b) {
  if (a.length != b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff == 0;
}
