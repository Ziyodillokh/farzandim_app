// Server biladigan ilova va qurilma ma'lumoti: versiya (`X-App-Version`) va «Qurilmalarim» dagi nom.

import 'dart:io';

import 'package:device_info_plus/device_info_plus.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:parvoz_core/parvoz_core.dart';

Future<AppInfo> loadAppInfo() async {
  final package = await PackageInfo.fromPlatform();
  final devices = DeviceInfoPlugin();
  if (Platform.isIOS) {
    final ios = await devices.iosInfo;
    return AppInfo(
      platform: DevicePlatform.ios,
      version: appVersionFrom(package.version, package.buildNumber),
      deviceName: ios.modelName,
    );
  }
  final android = await devices.androidInfo;
  return AppInfo(
    platform: DevicePlatform.android,
    version: appVersionFrom(package.version, package.buildNumber),
    deviceName: androidDeviceName(android.manufacturer, android.model),
  );
}

/// Server faqat `1.0.3` yoki `1.0.3+27` ni qabul qiladi: qo'shimchalar (`-dev` va h.k.) olib tashlanadi.
String appVersionFrom(String version, String buildNumber) {
  final core = RegExp(r'^\d{1,4}\.\d{1,4}\.\d{1,4}').stringMatch(version.trim()) ?? '0.0.0';
  final build = RegExp(r'^\d{1,6}$').hasMatch(buildNumber.trim()) ? buildNumber.trim() : null;
  return build == null ? core : '$core+$build';
}

/// «xiaomi» + «Redmi Note 12» → «Xiaomi Redmi Note 12»; model ishlab chiqaruvchi nomi bilan boshlansa takrorlanmaydi.
String androidDeviceName(String manufacturer, String model) {
  final maker = manufacturer.trim();
  final name = model.trim();
  if (maker.isEmpty) return name;
  if (name.toLowerCase().startsWith(maker.toLowerCase())) return name;
  final capitalized = maker[0].toUpperCase() + maker.substring(1);
  return '$capitalized $name'.trim();
}
