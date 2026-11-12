// ─────────────────────────────────────────────────────────────────────
// DeviceInfoService — bola qurilma ma'lumotini Backend'ga yuboruvchi
// ─────────────────────────────────────────────────────────────────────
//
// Pairing tugagach `start()` chaqiriladi: telefon haqida (model, OS,
// batareya, Wi-Fi) ma'lumot yig'iladi va DARHOL Backend'ga yuboriladi,
// so'ng Timer.periodic orqali har 60 sekundda yangilanadi.
//
// MUHIM: bu heartbeat GPS/Location'ga BOG'LIQ EMAS. Avval qurilma
// ma'lumoti faqat LocationService POST /location ichida yuborilardi —
// agar bola Location ruxsatini bermasa yoki GPS o'chiq bo'lsa, ota-ona
// "Noma'lum qurilma" ko'rardi. Endi bu alohida, ruxsatsiz heartbeat.
//
// Online holat: backend `lastSeenAt` ni yangilaydi; ota-ona App online'ni
// shu vaqt yangiligiga qarab aniqlaydi (heartbeat to'xtasa → offline).

import 'dart:async';

import 'package:battery_plus/battery_plus.dart';
import 'package:device_info_plus/device_info_plus.dart';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart' show debugPrint;
import 'package:package_info_plus/package_info_plus.dart';
import 'package:permission_handler/permission_handler.dart';

import 'package:farzandim_child/core/auth/token_storage.dart';
import 'package:farzandim_child/core/network/dio_client.dart';
import 'package:farzandim_child/core/platform/platform_capabilities.dart';
import 'package:farzandim_child/features/app_restrictions/data/services/usage_stats_service.dart';
import 'package:farzandim_child/features/device_info/data/models/child_device_info.dart';
import 'package:farzandim_child/features/screen_time/data/screen_time_channel.dart';

class DeviceInfoService {
  final DeviceInfoPlugin _deviceInfo = DeviceInfoPlugin();
  final Battery _battery = Battery();
  final TokenStorage _tokenStorage = TokenStorage();
  final UsageStatsService _usageStats = UsageStatsService();

  Timer? _updateTimer;
  Dio? _dio;
  String? _childId;

  /// iOS Ekran vaqti ruxsati — backend'ga oxirgi yuborilgan qiymat. Faqat
  /// o'zgarganda yuboriladi (o'chirilsa ota-onaga ogohlantirish ketadi).
  bool? _sentScreenTimePermission;

  /// Backend `screenTimePermission` maydonini bilmaydi (eski versiya, 400) —
  /// shu sessiyada qayta urinilmaydi.
  bool _isScreenTimeFieldRejected = false;

  /// Heartbeat oralig'i — har 20 sek (batareya/zaryadlanish deyarli real-time
  /// yangilanishi uchun). Ota-ona ekranida ham 10s'da bir qayta o'qiladi.
  static const Duration _interval = Duration(seconds: 20);

  // Auth + REFRESH interceptorli Dio — 15-daqiqalik access token tugaganda
  // avtomatik yangilanadi, shu sababli heartbeat to'xtab qolmaydi (ilgari
  // o'z Dio'sida refresh yo'q edi → 15 daqiqadan keyin 401 → offline).
  Dio _buildDio() => createBackendDio(_tokenStorage);

  /// Foreground service (background isolate) `onRepeatEvent`'idan chaqiriladi —
  /// kafolatlangan 60s heartbeat (ichki timer hiqqildasa ham online qoladi).
  Future<void> ping() async {
    _dio ??= _buildDio();
    await _sendUpdate();
  }

  /// Pairing tugagach chaqiriladi — darhol bir heartbeat + davriy timer.
  Future<void> start({
    required String parentUid, // saqlanmaydi — API mosligi uchun
    required String childId,
  }) async {
    _childId = childId;
    _dio ??= _buildDio();

    await _sendUpdate(); // darhol — "Noma'lum qurilma" ni tezda to'g'rilaydi

    _updateTimer?.cancel();
    _updateTimer = Timer.periodic(_interval, (_) => unawaited(_sendUpdate()));
  }

  void stop() {
    _updateTimer?.cancel();
    _updateTimer = null;
  }

  /// Qurilma ma'lumotini yig'ib Backend'ga POST qiladi (GPS'siz).
  Future<void> _sendUpdate() async {
    final childId = _childId;
    final dio = _dio;
    if (childId == null || dio == null) return;
    try {
      final info = await _collectDeviceInfo();
      final perms = await _collectPermissions();
      final body = <String, dynamic>{
        if (info.batteryLevel != null) 'batteryLevel': info.batteryLevel,
        if (info.isCharging != null) 'isCharging': info.isCharging,
        if (info.deviceModel != null) 'deviceModel': info.deviceModel,
        if (info.androidVersion != null) 'androidVersion': info.androidVersion,
        if (info.appVersion != null) 'appVersion': info.appVersion,
        // `wifiName` ATAYLAB yuborilmaydi — Google Play Families siyosati
        // SSID uzatishni taqiqlaydi (2026-08-17 rad javobi).
        // OS-ruxsat holatlari (Block 4 / M12) — ota-onaga ko'rsatish uchun.
        if (perms.location != null) 'locationPermission': perms.location,
        if (perms.notification != null)
          'notificationPermission': perms.notification,
        if (perms.background != null) 'backgroundAllowed': perms.background,
        if (perms.accessibility != null)
          'accessibilityEnabled': perms.accessibility,
        // Ekran vaqti / ilova statistikasi shu ruxsatsiz yig'ilmaydi —
        // ota-onaga aniq sabab ("ulanmagan" emas, "ruxsat yo'q").
        if (perms.usage != null) 'usagePermission': perms.usage,
        // Blok ekrani (overlay) shu ruxsatsiz chiqmaydi — maktab panelida
        // "Ruxsat yo'q" aynan shu bo'yicha ko'rinadi.
        if (perms.overlay != null) 'overlayPermission': perms.overlay,
      };
      await dio.post<void>('/children/$childId/device-info', data: body);
    } catch (e) {
      debugPrint('DeviceInfo heartbeat xato: $e');
    }
    await _sendScreenTimePermission(dio, childId);
  }

  /// iOS: Family Controls ruxsati holati ALOHIDA so'rovda — backend hali bu
  /// maydonni bilmasa (forbidNonWhitelisted → 400) asosiy heartbeat yiqilmasin
  /// (aks holda ota-onaga soxta "aloqa uzildi" ketardi).
  Future<void> _sendScreenTimePermission(Dio dio, String childId) async {
    if (!PlatformCapabilities.isIOS || _isScreenTimeFieldRejected) return;
    final bool isAuthorized;
    try {
      isAuthorized = (await const ScreenTimeChannel().status()).isAuthorized;
    } catch (_) {
      return;
    }
    if (isAuthorized == _sentScreenTimePermission) return;
    try {
      await dio.post<void>(
        '/children/$childId/device-info',
        data: {'screenTimePermission': isAuthorized},
      );
      _sentScreenTimePermission = isAuthorized;
    } on DioException catch (e) {
      if (e.response?.statusCode == 400) _isScreenTimeFieldRejected = true;
      debugPrint(
        'DeviceInfo screenTimePermission xato: ${e.response?.statusCode}',
      );
    }
  }

  Future<ChildDeviceInfo> _collectDeviceInfo() async {
    String? deviceModel;
    String? androidVersion;
    String? appVersion;
    int? batteryLevel;
    bool? isCharging;

    try {
      if (PlatformCapabilities.isIOS) {
        // Backend maydoni `androidVersion` — ota-onada "OS versiyasi" sifatida
        // ko'rsatiladi, shuning uchun iOS'da ham shu maydonda yuboriladi.
        final iosInfo = await _deviceInfo.iosInfo;
        deviceModel = iosInfo.modelName;
        androidVersion = '${iosInfo.systemName} ${iosInfo.systemVersion}';
      } else {
        final androidInfo = await _deviceInfo.androidInfo;
        deviceModel = '${androidInfo.brand} ${androidInfo.model}';
        androidVersion = 'Android ${androidInfo.version.release}';
      }
    } catch (_) {
      // plugin xato — skip
    }

    try {
      final packageInfo = await PackageInfo.fromPlatform();
      appVersion = packageInfo.version;
    } catch (_) {
      // skip
    }

    try {
      batteryLevel = await _battery.batteryLevel;
      final state = await _battery.batteryState;
      isCharging = state == BatteryState.charging || state == BatteryState.full;
    } catch (_) {
      // skip
    }

    // ⚠️ Wi-Fi nomi (SSID) YIG'ILMAYDI — 2026-08-17 Google Play "Families
    // Device Identifiers" rad javobi: faqat bolalarga mo'ljallangan ilova
    // SSID/BSSID/AAID/IMEI uzatishi TAQIQLANADI. Ilgari bu yerda
    // `_networkInfo.getWifiName()` bor edi. Qayta tiklamang.

    return ChildDeviceInfo(
      deviceModel: deviceModel,
      androidVersion: androidVersion,
      appVersion: appVersion,
      batteryLevel: batteryLevel,
      isCharging: isCharging,
      isOnline: true,
    );
  }

  /// OS-ruxsat holatlarini yig'adi (Block 4 / M12). Har biri mustaqil —
  /// biri xato bersa boshqalari baribir yuboriladi. `null` = aniqlanmadi.
  Future<
    ({
      bool? location,
      bool? notification,
      bool? background,
      bool? accessibility,
      bool? usage,
      bool? overlay,
    })
  >
  _collectPermissions() async {
    Future<bool?> safe(Future<bool> Function() check) async {
      try {
        return await check();
      } catch (_) {
        return null;
      }
    }

    // iOS'da batareya optimizatsiyasi, Accessibility va UsageStats yo'q —
    // `false` yuborilsa ota-ona ilovasi soxta "ruxsat yo'q" ogohlantirishini
    // ko'rsatardi. `null` = maydon yuborilmaydi.
    final hasAndroidControls = PlatformCapabilities.hasAndroidControls;
    return (
      // Background kuzatuv uchun tizim ASLIDA talab qiladigan ruxsat —
      // locationAlways ("Har doim"). whenInUse hisobotda "to'liq" ko'rinib
      // ota-onani chalg'itardi (Android 11+ da background fix kelmaydi).
      // Android <10'da permission_handler buni fine-location'ga map qiladi.
      location: await safe(() => Permission.locationAlways.isGranted),
      notification: await safe(() => Permission.notification.isGranted),
      background: hasAndroidControls
          ? await safe(() => Permission.ignoreBatteryOptimizations.isGranted)
          : null,
      accessibility: hasAndroidControls
          ? await safe(_usageStats.isAccessibilityEnabled)
          : null,
      // PACKAGE_USAGE_STATS — ekran vaqti manbasi.
      usage: hasAndroidControls ? await safe(_usageStats.hasPermission) : null,
      // SYSTEM_ALERT_WINDOW — "Boshqa ilovalar ustidan ko'rsatish" (blok ekrani).
      overlay: hasAndroidControls
          ? await safe(() => Permission.systemAlertWindow.isGranted)
          : null,
    );
  }

  /// Logout yoki ilova yopilganda — timerni to'xtatadi. Online holat
  /// backend'da `lastSeenAt` eskirishi orqali avtomatik "offline" bo'ladi.
  Future<void> markOffline() async {
    stop();
  }
}
