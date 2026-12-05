// Ishga tushish: yadro (`parvoz_core`), birinchi ishga tushishdagi tozalash, saqlangan sessiya va ilova. Har qanday
// kutilmagan xato bo'sh ekran emas — «Qayta urinish» ekrani (StartupFailureApp).

import 'dart:async';
import 'dart:developer' as developer;
import 'dart:ui';

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/first_launch.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/app/startup_failure.dart';
import 'package:farzandim_teacher/core/env/app_env.dart';
import 'package:farzandim_teacher/core/platform/app_identity.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<void> bootstrap(AppEnv env) async {
  WidgetsFlutterBinding.ensureInitialized();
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
  final firstLaunch = await _firstLaunch(core);
  final resumeAllowed = firstLaunch != FirstLaunch.purgeIncomplete;
  final signedIn = resumeAllowed && await _restore(core);
  return ProviderScope(
    overrides: [
      parvozCoreProvider.overrideWithValue(core),
      appEnvProvider.overrideWithValue(env),
      initialSignedInProvider.overrideWithValue(signedIn),
      sessionResumeAllowedProvider.overrideWithValue(resumeAllowed),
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

/// Tokenlar va server matnlari jurnalga yozilmaydi — faqat xato turi va stek.
void _log(String message, StackTrace? stackTrace) => developer.log(message, name: 'ustoz', stackTrace: stackTrace);
