// Firebase (FCM) sozlamasi build paytida beriladi: `--dart-define-from-file=firebase/firebase.<flavor>.json`. Repo
// qoidasi bo'yicha Firebase sozlamasi sir sifatida saqlanadi — fayllar repoga kirmaydi (lokal; CI'da — secret'dan).
// Berilmasa yoki boshqa flavor'niki bo'lsa — push o'chiq, ilova ishlayveradi. iOS — Apple App ID va APNs kalitidan keyin.

import 'package:farzandim_teacher/core/env/app_env.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

abstract final class UstozFirebaseConfig {
  static const _flavor = String.fromEnvironment('USTOZ_FIREBASE_FLAVOR');
  static const _apiKey = String.fromEnvironment('USTOZ_FIREBASE_API_KEY');
  static const _appId = String.fromEnvironment('USTOZ_FIREBASE_APP_ID');
  static const _senderId = String.fromEnvironment('USTOZ_FIREBASE_SENDER_ID');
  static const _projectId = String.fromEnvironment('USTOZ_FIREBASE_PROJECT_ID');

  /// Shu build uchun sozlama; `null` — push yo'q.
  static FirebaseOptions? current(AppFlavor flavor, TargetPlatform platform) => resolve(
    flavor,
    platform,
    values: (flavor: _flavor, apiKey: _apiKey, appId: _appId, senderId: _senderId, projectId: _projectId),
  );

  /// Dev ilovasi (`com.farzandim.teacher.dev`) prod sozlamasi bilan yig'ilsa token boshqa paketniki bo'lardi va push jim
  /// ishlamasdi — shuning uchun flavor mos kelmasa sozlama ishlatilmaydi.
  @visibleForTesting
  static FirebaseOptions? resolve(
    AppFlavor flavor,
    TargetPlatform platform, {
    required ({String flavor, String apiKey, String appId, String senderId, String projectId}) values,
  }) {
    if (platform != TargetPlatform.android || values.flavor != flavor.name) return null;
    if ([values.apiKey, values.appId, values.senderId, values.projectId].any((value) => value.isEmpty)) return null;
    return FirebaseOptions(
      apiKey: values.apiKey,
      appId: values.appId,
      messagingSenderId: values.senderId,
      projectId: values.projectId,
    );
  }
}
