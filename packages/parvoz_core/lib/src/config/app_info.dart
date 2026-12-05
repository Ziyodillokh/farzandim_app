// Ilova va qurilma haqida server biladigan narsa: platforma, versiya (`X-App-Version`) va «Qurilmalarim» dagi nom.

/// Qurilma platformasi.
enum DevicePlatform { android, ios }

/// Server qiymatlari (enhanced enum o'rniga — formatlovchi versiyalari bir xil natija bersin).
extension DevicePlatformWire on DevicePlatform {
  /// Tana maydoni (`device.platform`).
  String get wire => switch (this) {
    DevicePlatform.android => 'ANDROID',
    DevicePlatform.ios => 'IOS',
  };

  /// `/mobile/config?platform=` qiymati.
  String get query => name;
}

final class AppInfo {
  const AppInfo({required this.platform, required this.version, required this.deviceName});

  /// Qurilma nomi serverda ko'pi bilan shuncha belgi.
  static const maxDeviceNameLength = 80;

  final DevicePlatform platform;

  /// `1.0.3` yoki `1.0.3+27` — server shu shakldagina qabul qiladi.
  final String version;

  /// Masalan «Redmi Note 12» — xodim «Qurilmalarim» da o'z telefonini taniydi.
  final String deviceName;

  /// Serverga yuboriladigan nom: bo'sh joylar qisqartirilgan, chegaradan oshmaydi, bo'sh bo'lmaydi.
  String get safeDeviceName {
    final name = deviceName.trim().replaceAll(RegExp(r'\s+'), ' ');
    if (name.isEmpty) return platform == DevicePlatform.ios ? 'iPhone' : 'Android';
    return name.length <= maxDeviceNameLength ? name : name.substring(0, maxDeviceNameLength);
  }
}
