// Ilova va qurilma haqida server biladigan narsa: platforma, versiya (`X-App-Version`) va «Qurilmalarim» dagi nom.

/// Server `platform` qiymati.
enum DevicePlatform {
  android('ANDROID', 'android'),
  ios('IOS', 'ios')
  ;

  const DevicePlatform(this.wire, this.query);

  /// Tana maydoni (`device.platform`).
  final String wire;

  /// `/mobile/config?platform=` qiymati.
  final String query;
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
