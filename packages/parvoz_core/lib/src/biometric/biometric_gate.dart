// Kuchli biometriya (TZ U04): ilova qulfini barmoq izi / yuz bilan ochish. `local_auth` Android'da har doim
// `BIOMETRIC_WEAK` ga ham ruxsat beradi — shuning uchun o'z native qismi:
// - Android: `BiometricPrompt` faqat `BIOMETRIC_STRONG` + Keystore AES kaliti (`CryptoObject`), yangi barmoq izi
//   qo'shilsa kalit bekor bo'ladi;
// - iOS: Keychain yozuvi `.biometryCurrentSet` bilan (Face ID / Touch ID), ro'yxat o'zgarsa yozuv ochilmaydi.
// Natija «tugma bosildi» emas — himoyalangan chip kalitdan foydalanishga ruxsat berganidan keyingina `success`.

import 'package:flutter/services.dart';

enum BiometricAvailability {
  /// Kuchli biometriya bor va yozilgan.
  available,

  /// Qurilma quvvatlaydi, lekin barmoq izi / yuz yozilmagan.
  notEnrolled,

  /// Kuchli biometriya yo'q (yoki faqat kuchsiz turi bor).
  unsupported,
}

enum BiometricResult {
  success,

  /// Foydalanuvchi bekor qildi yoki «PIN kod» ni tanladi.
  cancelled,

  /// Ko'p xato urinish — tizim biometriyani vaqtincha to'xtatdi.
  lockout,

  /// Barmoq izi / yuz ro'yxati o'zgargan yoki biometriya yoqilmagan — kalit bekor, PIN bilan kirish kerak.
  invalidated,

  /// Ishlatib bo'lmaydi (biometriya yo'q, oyna ochilmadi, chip xatosi).
  unavailable,
}

/// Tizim oynasidagi matnlar.
final class BiometricPromptText {
  const BiometricPromptText({required this.title, required this.cancel, this.subtitle});

  final String title;
  final String? subtitle;

  /// Bekor qilish tugmasi (masalan, «PIN kod»).
  final String cancel;

  Map<String, Object?> toMap() => {'title': title, 'subtitle': subtitle, 'cancel': cancel};
}

abstract interface class BiometricGate {
  Future<BiometricAvailability> availability();

  /// Biometriyaga bog'langan kalitni yaratadi va bir marta tasdiqlatadi. `success` bo'lmasa — kalit o'chiriladi.
  Future<BiometricResult> enable(BiometricPromptText text);

  Future<BiometricResult> authenticate(BiometricPromptText text);

  /// Kalitni o'chiradi (o'chirish va tozalashda). Kalit yo'q bo'lsa ham xato emas.
  Future<void> disable();
}

/// Native plagin orqali (Kotlin / Swift — `ParvozCorePlugin`, alohida kanal va navbat: biometriya oynasi qurilma
/// kaliti amallarini to'sib qo'ymasin).
class PlatformBiometricGate implements BiometricGate {
  PlatformBiometricGate({MethodChannel? channel}) : _channel = channel ?? const MethodChannel(channelName);

  static const channelName = 'uz.parvoz.core/biometric';

  final MethodChannel _channel;

  @override
  Future<BiometricAvailability> availability() async {
    try {
      return switch (await _channel.invokeMethod<String>('availability')) {
        'available' => BiometricAvailability.available,
        'notEnrolled' => BiometricAvailability.notEnrolled,
        _ => BiometricAvailability.unsupported,
      };
    } on PlatformException {
      return BiometricAvailability.unsupported;
    } on MissingPluginException {
      return BiometricAvailability.unsupported;
    }
  }

  @override
  Future<BiometricResult> enable(BiometricPromptText text) => _prompt('enable', text);

  @override
  Future<BiometricResult> authenticate(BiometricPromptText text) => _prompt('authenticate', text);

  Future<BiometricResult> _prompt(String method, BiometricPromptText text) async {
    try {
      return switch (await _channel.invokeMethod<String>(method, text.toMap())) {
        'success' => BiometricResult.success,
        'cancelled' => BiometricResult.cancelled,
        'lockout' => BiometricResult.lockout,
        'invalidated' => BiometricResult.invalidated,
        _ => BiometricResult.unavailable,
      };
    } on PlatformException {
      return BiometricResult.unavailable;
    } on MissingPluginException {
      return BiometricResult.unavailable;
    }
  }

  @override
  Future<void> disable() async {
    try {
      await _channel.invokeMethod<void>('disable');
    } on MissingPluginException {
      // Plagin yo'q (test / boshqa platforma) — o'chiradigan kalit ham yo'q.
    }
  }
}
