// FCM fon ishlovchisi — alohida isolate (ilova yopiq yoki fonda). Faqat tozalash xabari (`STAFF_SESSION_WIPE`):
// sessiya tokeni va qurilma kaliti o'chiriladi, faqat xabar shu telefonning joriy sessiyasiga tegishli bo'lsa (TZ U06).
// Tarmoqqa chiqilmaydi — shuning uchun ilova ma'lumoti (versiya) kerak emas. Ilova keshi paydo bo'lganda uning
// tozalash qadamlari shu yerda ham ro'yxatga olinishi SHART (docs/USTOZ-REJA.md, P25).

import 'dart:io';
import 'dart:ui';

import 'package:farzandim_teacher/core/env/app_env.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:parvoz_core/parvoz_core.dart';

@pragma('vm:entry-point')
Future<void> onBackgroundPush(RemoteMessage message) async {
  if (message.data['type'] != PushTypes.sessionWipe) return;
  DartPluginRegistrant.ensureInitialized();
  final core = ParvozCore.create(
    config: const ApiConfig(baseUrl: AppEnv.productionApi),
    // Faqat tozalash — tarmoq so'rovi yo'q, versiya va qurilma nomi ishlatilmaydi.
    app: AppInfo(
      platform: Platform.isIOS ? DevicePlatform.ios : DevicePlatform.android,
      version: '0.0.0',
      deviceName: '',
    ),
  );
  await core.push.handle(Map<String, Object?>.of(message.data));
}
