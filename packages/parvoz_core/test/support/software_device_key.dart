// Testlar uchun haqiqiy P-256 ECDSA kaliti (pointycastle): ochiq kalit — iOS kabi 65 bayt `04‖X‖Y`, imzo — DER.
// Server bilan kontrakt testida ham shu kalit ishlatiladi.

import 'dart:convert';
import 'dart:typed_data';

import 'package:parvoz_core/parvoz_core.dart';
import 'package:pointycastle/export.dart';

class SoftwareDeviceKey implements DeviceKey {
  SoftwareDeviceKey({int seed = 7}) : _seed = seed;

  final int _seed;
  AsymmetricKeyPair<ECPublicKey, ECPrivateKey>? _pair;
  int generated = 0;
  int deletes = 0;

  /// Imzolangan matnlar (UTF-8 dan qaytarilgan) — testlar kanonik matnni tekshiradi.
  final signedMessages = <String>[];

  /// Imzo xatosini (native kod) yoki osilib qolgan chipni simulyatsiya qilish.
  String? failSignWith;
  Duration signDelay = Duration.zero;

  bool get exists => _pair != null;

  @override
  Future<String> publicKey() async => base64.encode(_keyPair().publicKey.Q!.getEncoded(false));

  @override
  Future<Uint8List> sign(Uint8List message) async {
    if (signDelay > Duration.zero) await Future<void>.delayed(signDelay);
    final failure = failSignWith;
    if (failure != null) throw DeviceKeyException(failure);
    final pair = _pair;
    if (pair == null) throw const DeviceKeyException('NO_KEY');
    signedMessages.add(utf8.decode(message));
    final signer = ECDSASigner(SHA256Digest(), HMac(SHA256Digest(), 64))
      ..init(true, PrivateKeyParameter<ECPrivateKey>(pair.privateKey));
    return _der(signer.generateSignature(message) as ECSignature);
  }

  @override
  Future<void> delete() async {
    _pair = null;
    deletes++;
  }

  /// DER imzoni ochiq kalit bilan tekshiradi.
  bool verify(String message, String signatureBase64) {
    final pair = _pair;
    if (pair == null) return false;
    final verifier = ECDSASigner(SHA256Digest())..init(false, PublicKeyParameter<ECPublicKey>(pair.publicKey));
    return verifier.verifySignature(Uint8List.fromList(utf8.encode(message)), _fromDer(base64.decode(signatureBase64)));
  }

  AsymmetricKeyPair<ECPublicKey, ECPrivateKey> _keyPair() {
    final existing = _pair;
    if (existing != null) return existing;
    final seed = Uint8List.fromList(List.generate(32, (i) => (_seed * 31 + i + generated * 7) % 256));
    final random = FortunaRandom()..seed(KeyParameter(seed));
    final generator = ECKeyGenerator()
      ..init(ParametersWithRandom(ECKeyGeneratorParameters(ECCurve_secp256r1()), random));
    final pair = generator.generateKeyPair();
    generated++;
    return _pair = AsymmetricKeyPair(pair.publicKey, pair.privateKey);
  }

  static Uint8List _der(ECSignature signature) {
    final r = _derInteger(signature.r);
    final s = _derInteger(signature.s);
    return Uint8List.fromList([0x30, r.length + s.length, ...r, ...s]);
  }

  static List<int> _derInteger(BigInt value) {
    var bytes = _unsigned(value);
    if (bytes.isEmpty || bytes.first >= 0x80) bytes = [0, ...bytes];
    return [0x02, bytes.length, ...bytes];
  }

  static List<int> _unsigned(BigInt value) {
    final bytes = <int>[];
    var rest = value;
    while (rest > BigInt.zero) {
      bytes.insert(0, (rest & BigInt.from(0xff)).toInt());
      rest = rest >> 8;
    }
    return bytes;
  }

  static ECSignature _fromDer(List<int> der) {
    var offset = 2;
    BigInt read() {
      final length = der[offset + 1];
      final value = der.sublist(offset + 2, offset + 2 + length);
      offset += 2 + length;
      return value.fold(BigInt.zero, (acc, byte) => (acc << 8) | BigInt.from(byte));
    }

    final r = read();
    return ECSignature(r, read());
  }
}
