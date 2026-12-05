// Ishga tushish: yadro (`parvoz_core`), birinchi ishga tushishdagi tozalash, saqlangan sessiya va ilova.

import 'dart:async';
import 'dart:developer' as developer;
import 'dart:ui';

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/first_launch.dart';
import 'package:farzandim_teacher/app/providers.dart';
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
    _log(details.exceptionAsString(), details.stack);
  };
  PlatformDispatcher.instance.onError = (error, stackTrace) {
    _log('$error', stackTrace);
    return true;
  };

  final core = ParvozCore.create(
    config: ApiConfig(baseUrl: env.apiBaseUrl),
    app: await loadAppInfo(),
    onWipeError: (step, error, stackTrace) => _log('wipe $step: $error', stackTrace),
  );
  await FirstLaunchGuard(await SharedPreferences.getInstance()).purgeIfFirstLaunch(core.wipe);
  final signedIn = await _restore(core);

  runApp(
    ProviderScope(
      overrides: [
        parvozCoreProvider.overrideWithValue(core),
        appEnvProvider.overrideWithValue(env),
        initialSignedInProvider.overrideWithValue(signedIn),
      ],
      child: const UstozApp(),
    ),
  );
}

/// Ombor o'qilmasa (xavfsiz ombor xatosi) — ulanish ekrani: xodim qayta ulanadi, server eski sessiyani yopadi.
Future<bool> _restore(ParvozCore core) async {
  try {
    return await core.session.restore();
  } on ApiFailure catch (failure) {
    _log('restore failed: $failure', null);
    return false;
  }
}

/// Tokenlar hech qachon jurnalga yozilmaydi — faqat xato turi va stek.
void _log(String message, StackTrace? stackTrace) => developer.log(message, name: 'ustoz', stackTrace: stackTrace);
