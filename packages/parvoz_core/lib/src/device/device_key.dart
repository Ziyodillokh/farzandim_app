// Qurilma kaliti (TZ U03): P-256 juft, yopiq kalit qurilmaning himoyalangan chipidan chiqmaydi (Android Keystore /
// StrongBox, iOS Secure Enclave). Har refresh shu kalit bilan imzolanadi — token boshqa telefonga ko'chirilsa ishlamaydi.

import 'package:flutter/services.dart';

abstract interface class DeviceKey {
  /// Ochiq kalit, base64: Android — SPKI DER, iOS — 65 bayt `04‖X‖Y` (server ikkalasini qabul qiladi).
  /// Kalit yo'q bo'lsa yaratiladi.
  Future<String> publicKey();

  /// [message] ning ECDSA P-256 / SHA-256 imzosi (DER).
  Future<Uint8List> sign(Uint8List message);

  /// Kalitni o'chiradi (tozalashda). Keyingi [publicKey] yangisini yaratadi.
  Future<void> delete();
}

/// Kalit amalini bajarib bo'lmadi (chip xatosi, kalit yo'qolgan).
final class DeviceKeyException implements Exception {
  const DeviceKeyException(this.code, [this.message]);

  final String code;
  final String? message;

  @override
  String toString() => 'DeviceKeyException($code${message == null ? '' : ': $message'})';
}

/// Native plagin orqali (Kotlin / Swift — `ParvozCorePlugin`).
class PlatformDeviceKey implements DeviceKey {
  PlatformDeviceKey({MethodChannel? channel}) : _channel = channel ?? const MethodChannel(channelName);

  static const channelName = 'uz.parvoz.core/device_key';

  final MethodChannel _channel;

  @override
  Future<String> publicKey() async {
    final key = await _invoke<String>('publicKey');
    if (key == null || key.isEmpty) throw const DeviceKeyException('EMPTY_PUBLIC_KEY');
    return key;
  }

  @override
  Future<Uint8List> sign(Uint8List message) async {
    final signature = await _invoke<Uint8List>('sign', {'message': message});
    if (signature == null || signature.isEmpty) throw const DeviceKeyException('EMPTY_SIGNATURE');
    return signature;
  }

  @override
  Future<void> delete() => _invoke<void>('delete');

  Future<T?> _invoke<T>(String method, [Map<String, Object?>? arguments]) async {
    try {
      return await _channel.invokeMethod<T>(method, arguments);
    } on PlatformException catch (error) {
      throw DeviceKeyException(error.code, error.message);
    } on MissingPluginException {
      throw const DeviceKeyException('UNAVAILABLE', 'Device key plugin is not registered');
    }
  }
}
