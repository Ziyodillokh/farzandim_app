// Skrinshot va ekran yozuvini taqiqlash (dizayn E14): uy ishini tekshirish ekranida o'quvchi ishi (rasm, ism) telefon
// xotirasiga yoki boshqa ilovaga tushmasin. Android — oynaga `FLAG_SECURE` (MainActivity). iOS'da taqiqlab bo'lmaydi —
// hech narsa qilinmaydi.

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Bir nechta ekran bir vaqtda so'rashi mumkin (bir ish yopilib, keyingisi ochilayotganda) — hisoblagich: oxirgisi
/// qo'yib yuborganda taqiq olinadi.
abstract final class SecureScreen {
  @visibleForTesting
  static const channel = MethodChannel('com.farzandim.teacher/secure');

  static int _holders = 0;

  /// Ekran ochildi (`initState`).
  static void acquire() {
    _holders++;
    if (_holders == 1) unawaited(_set(on: true));
  }

  /// Ekran yopildi (`dispose`). [acquire] siz chaqirilsa — hech narsa qilmaydi.
  static void release() {
    if (_holders == 0) return;
    _holders--;
    if (_holders == 0) unawaited(_set(on: false));
  }

  static Future<void> _set({required bool on}) async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return;
    try {
      await channel.invokeMethod<void>('setSecure', on);
    } on MissingPluginException {
      // Testlar va kanal ulanmagan muhit — taqiq yo'q, ekran ishlayveradi.
    } on PlatformException catch (error) {
      // Taqiq qo'yilmasa ham tekshirish to'xtamaydi; sabab jurnalda qoladi.
      debugPrint('SecureScreen.setSecure($on): ${error.code} ${error.message}');
    }
  }
}
