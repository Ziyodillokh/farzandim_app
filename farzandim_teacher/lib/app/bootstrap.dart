// Ishga tushish: yadro (`parvoz_core`), birinchi ishga tushishdagi tozalash, saqlangan sessiya va ilova. Har qanday
// kutilmagan xato bo'sh ekran emas — «Qayta urinish» ekrani (StartupFailureApp).

import 'dart:async';
import 'dart:developer' as developer;

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/app_wipe.dart';
import 'package:farzandim_teacher/app/first_launch.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/app/push_arrivals.dart';
import 'package:farzandim_teacher/app/push_taps.dart';
import 'package:farzandim_teacher/app/startup_failure.dart';
import 'package:farzandim_teacher/core/env/app_env.dart';
import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/core/lock/lock_store.dart';
import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:farzandim_teacher/core/platform/app_identity.dart';
import 'package:farzandim_teacher/core/push/background.dart';
import 'package:farzandim_teacher/core/push/firebase_config.dart';
import 'package:farzandim_teacher/core/push/push_controller.dart';
import 'package:farzandim_teacher/core/push/push_transport.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_choice_store.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:parvoz_core/parvoz_core.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<void> bootstrap(AppEnv env) async {
  WidgetsFlutterBinding.ensureInitialized();
  // Shriftlar ilova ichida (`assets/google_fonts`) — tarmoqdan yuklanmaydi (internetsiz ham, maxfiylik uchun ham).
  GoogleFonts.config.allowRuntimeFetching = false;
  FlutterError.onError = (details) {
    FlutterError.presentError(details);
    _log('flutter error: ${details.exception.runtimeType}', details.stack);
  };
  PlatformDispatcher.instance.onError = (error, stackTrace) {
    _log('uncaught: ${error.runtimeType}', stackTrace);
    return true;
  };
  try {
    runApp(await _buildApp(env));
  } on Object catch (error, stackTrace) {
    _log('startup failed: ${error.runtimeType}', stackTrace);
    runApp(StartupFailureApp(onRetry: () => unawaited(bootstrap(env))));
  }
}

Future<Widget> _buildApp(AppEnv env) async {
  // Ilova va qurilma ma'lumoti o'qilmasa — xato ekrani (uydirma versiya yuborilmaydi: server «Yangilang» deyardi).
  final core = ParvozCore.create(
    config: ApiConfig(baseUrl: env.apiBaseUrl),
    app: await loadAppInfo(),
    onWipeError: (step, error, stackTrace) => _log('wipe $step: ${error.runtimeType}', stackTrace),
  );
  // Ilova qadamlari birinchi ishga tushishdagi tozalashdan OLDIN: Keychain'da eski o'rnatishning PIN yozuvi ham qolmasin.
  final lockStore = SecureLockStore();
  final biometrics = PlatformBiometricGate();
  registerAppWipeSteps(core, lockStore: lockStore, biometrics: biometrics);
  final firstLaunch = await _firstLaunch(core);
  final resumeAllowed = firstLaunch != FirstLaunch.purgeIncomplete;
  final signedIn = resumeAllowed && await _restore(core);
  final lockBoot = signedIn ? await _readLock(lockStore) : LockBoot.missing;
  final pushTaps = PushTaps();
  final pushArrivals = PushArrivals();
  await _startPush(env, core, signedIn: signedIn, taps: pushTaps, arrivals: pushArrivals);
  final shellChoices = await _shellChoices();
  return ProviderScope(
    overrides: [
      parvozCoreProvider.overrideWithValue(core),
      pushTapsProvider.overrideWithValue(pushTaps),
      pushArrivalsProvider.overrideWithValue(pushArrivals),
      appEnvProvider.overrideWithValue(env),
      initialSignedInProvider.overrideWithValue(signedIn),
      sessionResumeAllowedProvider.overrideWithValue(resumeAllowed),
      lockStoreProvider.overrideWithValue(lockStore),
      biometricGateProvider.overrideWithValue(biometrics),
      initialLockProvider.overrideWithValue(lockBoot),
      shellChoiceStoreProvider.overrideWithValue(shellChoices),
    ],
    child: const UstozApp(),
  );
}

/// Belgi o'qilmasa yoki tozalash xato bersa — ilova to'xtamaydi, bu safar sessiya tiklanmaydi.
Future<FirstLaunch> _firstLaunch(ParvozCore core) async {
  try {
    return await FirstLaunchGuard(await SharedPreferences.getInstance()).purgeIfFirstLaunch(core.wipe);
  } on Object catch (error, stackTrace) {
    _log('first launch check failed: ${error.runtimeType}', stackTrace);
    return FirstLaunch.purgeIncomplete;
  }
}

/// Qobiq tanlovi (rahbar / o'qituvchi) o'qilmasa — faqat xotirada: qobiq `/me` javobidan ochiladi, tanlov bu safar
/// saqlanmaydi.
Future<ShellChoiceStore> _shellChoices() async {
  try {
    return ShellChoiceStore(await SharedPreferences.getInstance());
  } on Object catch (error, stackTrace) {
    _log('shell choice unavailable: ${error.runtimeType}', stackTrace);
    return ShellChoiceStore();
  }
}

/// Push (TZ P17): faqat Firebase sozlamasi berilgan build'da (hozircha Android). Xato — push o'chiq, ilova ishlayveradi.
/// Bosilgan bildirishnoma manzili [taps] ga — ilova uni qulf ochilgach ochadi; oldingi planda kelgani — [arrivals] ga.
Future<void> _startPush(
  AppEnv env,
  ParvozCore core, {
  required bool signedIn,
  required PushTaps taps,
  required PushArrivals arrivals,
}) async {
  final options = UstozFirebaseConfig.current(env.flavor, defaultTargetPlatform);
  if (options == null) return;
  try {
    // «Qayta urinish» (StartupFailureApp) bootstrap'ni qayta chaqiradi — Firebase ikkinchi marta ishga tushirilmaydi.
    if (Firebase.apps.isEmpty) await Firebase.initializeApp(options: options);
    FirebaseMessaging.onBackgroundMessage(onBackgroundPush);
    PushController(
      core: core,
      transport: FcmTransport(),
      onOpened: taps.open,
      onReceived: arrivals.add,
    ).start(signedIn: signedIn);
  } on Object catch (error, stackTrace) {
    _log('push disabled: ${error.runtimeType}', stackTrace);
  }
}

/// Ombor o'qilmasa (Keychain hali ochilmagan va h.k.) — ulanish ekrani; oldingi planga qaytishda `refresh()` sessiyani
/// qayta topsa, tiklaydi.
Future<bool> _restore(ParvozCore core) async {
  try {
    return await core.session.restore();
  } on Object catch (error, stackTrace) {
    _log('restore failed: ${error.runtimeType}', stackTrace);
    return false;
  }
}

/// Qulf yozuvi o'qilmasa — qulf ekrani (xavfsiz tomon), ochishda ombor qayta o'qiladi. Yozuv yo'q yoki buzilgan —
/// telefon tozalanadi (`LockController`).
Future<LockBoot> _readLock(LockStore store) async {
  try {
    return switch (await store.read()) {
      null => LockBoot.missing,
      PendingPin() => LockBoot.pending,
      LockRecord(:final failures) when failures >= PinPolicy.maxFailures => LockBoot.exhausted,
      LockRecord() => LockBoot.pinSet,
    };
  } on FormatException catch (error, stackTrace) {
    _log('lock record corrupt: ${error.runtimeType}', stackTrace);
    return LockBoot.missing;
  } on Object catch (error, stackTrace) {
    _log('lock read failed: ${error.runtimeType}', stackTrace);
    return LockBoot.unreadable;
  }
}

/// Tokenlar va server matnlari jurnalga yozilmaydi — faqat xato turi va stek.
void _log(String message, StackTrace? stackTrace) => developer.log(message, name: 'ustoz', stackTrace: stackTrace);
