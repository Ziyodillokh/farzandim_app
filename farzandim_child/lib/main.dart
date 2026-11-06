// ─────────────────────────────────────────────────────────────────────
// FARZANDIM CHILD — Asosiy kirish nuqtasi
// ─────────────────────────────────────────────────────────────────────
//
// 1. WidgetsFlutterBinding.ensureInitialized — Firebase init'dan oldin.
// 2. Firebase.initializeApp — Firestore, Auth, FCM uchun majburiy.
// 3. ProviderScope — Riverpod ishlashi uchun ildiz widget.

import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:farzandim_child/growth/kirish/data/account_registry.dart';
import 'package:farzandim_child/growth/kirish/data/account_scope.dart';
import 'package:farzandim_child/growth/men/lock/app_lock.dart';
import 'package:farzandim_child/growth/men/lock/lock_gate.dart';
import 'package:farzandim_child/growth/men/data/men_device.dart';
import 'package:farzandim_child/core/offline/offline_buffer.dart';
import 'package:farzandim_child/core/platform/platform_capabilities.dart';
import 'package:farzandim_child/core/realtime/socket_providers.dart';
import 'package:farzandim_child/core/routing/app_router.dart';
import 'package:farzandim_child/core/theme/app_theme.dart';
import 'package:farzandim_child/core/utils/release_logging.dart';
import 'package:farzandim_child/features/account/presentation/providers/language_sync_provider.dart';
import 'package:farzandim_child/features/app_restrictions/presentation/providers/unlock_request_provider.dart';
import 'package:farzandim_child/core/theme/theme_mode_provider.dart';
import 'package:farzandim_child/features/app_update/data/models/app_version_info.dart';
import 'package:farzandim_child/features/app_update/presentation/dialogs/force_update_dialog.dart';
import 'package:farzandim_child/features/app_update/presentation/providers/app_update_provider.dart';
import 'package:farzandim_child/features/background/data/services/background_service.dart';
import 'package:farzandim_child/features/notifications/data/services/fcm_service.dart';
import 'package:farzandim_child/features/notifications/presentation/providers/fcm_provider.dart';
import 'package:farzandim_child/firebase_options.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_crashlytics/firebase_crashlytics.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart' show debugPrint, kDebugMode, kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:farzandim_child/core/theme/app_fonts.dart';
import 'package:intl/date_symbol_data_local.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Release build'da debugPrint jurnalga yozmaydi (koordinata, token va
  // so'rov tanalari qurilma log'iga tushmasin).
  silenceDebugPrintInRelease();

  // iPhone: interfeys faqat portret. Info.plist landshaftni ham saqlaydi —
  // video pleyerlar to'liq ekranda landshaftga o'tadi va chiqishda yana
  // portretga qaytaradi (App Store audit F48).
  if (PlatformCapabilities.isIOS) {
    await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  }

  // ── Global xato tutqichlari (crash himoyasi) ──────────────────────
  // Ba'zi qurilmalarda (ayniqsa Xiaomi/MIUI) ushlanmagan Flutter yoki
  // async xato platformaga o'tib butun ilovani yopib qo'yardi
  // ("ilovadan chiqib ketyapti"). Quyidagilar bunday xatolarni tutib,
  // log qiladi va `true` qaytarib platformaga o'tkazmaydi — ilova
  // ekranda qoladi (oq/qora crash o'rniga).
  FlutterError.onError = (FlutterErrorDetails details) {
    FlutterError.presentError(details);
    debugPrint('[GLOBAL FlutterError] ${details.exceptionAsString()}');
  };
  WidgetsBinding.instance.platformDispatcher.onError = (error, stack) {
    debugPrint('[GLOBAL PlatformDispatcher] $error\n$stack');
    return true; // xato "handled" — ilova crash bo'lmaydi
  };

  // Google Fonts runtime fetching — web'da CORS/network bilan xato bersa
  // butun frame fail bo'ladi. Asset/bundled font yo'q bo'lsa system default
  // (Roboto) ishlatamiz. Mobil'da ham xavfsiz: offline holatda crash yo'q.
  GoogleFonts.config.allowRuntimeFetching = false;

  // ESLATMA: audiokitob background audio endi `audio_service`ning o'zi bilan
  // (custom `AudiobookAudioHandler`, `audiobooks/data/services/`) — LAZY,
  // `AudioPlayerNotifier` ichida birinchi `play()`da ishga tushadi, shu
  // sababli bu yerda global init shart emas. Avval `just_audio_background`
  // ishlatilgan edi va OLIB TASHLANGAN edi — sabab: o'sha paket global
  // `JustAudioPlatform.instance`ni almashtirib, BUTUN ilova bo'yicha faqat
  // BITTA `just_audio.AudioPlayer()`ga ruxsat beradi, bu esa ovozli xabar
  // chat player'ini (alohida instansiya) PlatformException bilan sindirgan
  // edi ("audio JIM qolib duration 0"). Custom handler faqat audiokitob
  // player'iga bog'langani uchun bu muammo endi yo'q (tafsilot: handler
  // faylidagi izoh).

  // ── PERF: init'lar PARALLEL (ketma-ket await o'rniga) ──────────────
  // Avval EasyLocalization → Firebase → date×2 KETMA-KET kutilardi (sekin
  // cold start). Endi hammasi parallel: Firebase (eng uzun, ~1-3s native)
  // bilan bir vaqtda localization + locale data yuklanadi. EasyLocalization
  // runApp'dagi widget'dan oldin tayyor bo'lishi shart — shuning uchun
  // Future.wait ichida (lekin Firebase bilan parallel).
  await Future.wait<void>([
    EasyLocalization.ensureInitialized(),
    _initFirebase(),
    // Locale data — DateFormat('d MMMM','uz') uchun (LocaleDataException oldini).
    initializeDateFormatting('uz_UZ', null),
    initializeDateFormatting('ru_RU', null),
    preloadAppFonts(),
  ]);

  // ── Crashlytics (faqat Firebase muvaffaqiyatli bo'lganda) ──────────
  // Yuqoridagi FlutterError/PlatformDispatcher handler'lar FAQAT
  // Flutter/Dart tarafidagi xatolarni tutadi. Android foreground
  // servislarida (RestrictionService, watchdog, UsageStatsPlugin va h.k.)
  // Kotlin darajasidagi crash bu handler'lardan O'TIB KETADI — Crashlytics
  // SDK esa native crash'larni ham ALOHIDA, avtomatik yozadi. "Ilova
  // ishdan chiqdi" holatlarini keyingi safar aniq stack trace bilan
  // tashxislash uchun MUHIM.
  if (!kIsWeb && Firebase.apps.isNotEmpty) {
    final previousOnError = FlutterError.onError;
    FlutterError.onError = (FlutterErrorDetails details) {
      previousOnError?.call(details);
      FirebaseCrashlytics.instance.recordFlutterFatalError(details);
    };
    final previousPlatformOnError =
        WidgetsBinding.instance.platformDispatcher.onError;
    WidgetsBinding.instance.platformDispatcher.onError = (error, stack) {
      previousPlatformOnError?.call(error, stack);
      FirebaseCrashlytics.instance
          .recordError(error, stack, fatal: true)
          .catchError((Object _) {});
      return true;
    };
    unawaited(
      FirebaseCrashlytics.instance
          .setCrashlyticsCollectionEnabled(!kDebugMode)
          .catchError((Object e) {
            debugPrint('[DEV] Crashlytics enable xato: $e');
          }),
    );
  }

  // Foreground Service notification kanali. Web'da no-op.
  if (!kIsWeb) {
    BackgroundService.init();
  }

  // Offline buffer — internet qaytganda eski qoldiqlarni flush qiladi.
  OfflineBuffer().start();

  // v5: qurilmadagi akkauntlar (A10) — ildiz faol akkaunt bilan quriladi.
  await AccountRegistry.instance.load();
  // Ilova qulfi: kod bo'lsa — birinchi kadrdanoq qulf ekrani.
  await AppLock.instance.load();

  runApp(
    EasyLocalization(
      supportedLocales: const [Locale('uz'), Locale('ru'), Locale('en')],
      path: 'assets/translations',
      fallbackLocale: const Locale('uz'),
      startLocale: const Locale('uz'),
      child: AccountScope(
        registry: AccountRegistry.instance,
        child: const ChildApp(),
      ),
    ),
  );
}

/// Web uchun Firebase config. `firebase_options.dart` `.gitignore`da (deploy'ga
/// bormaydi) va web'da `currentPlatform` SINXRON throw qiladi. Shuning uchun
/// web konfiguratsiyani SHU YERDA (git kuzatadigan faylda) beramiz — deploy'da
/// ham ishlashi uchun. To'liq web push/auth uchun keyin `flutterfire configure`
/// bilan rasmiy web appId olinadi.
const _webFirebaseOptions = FirebaseOptions(
  apiKey: 'AIzaSyCVQqj1-NIQwp9G566CS65ruw53Nzx6pDE',
  appId: '1:163835260058:web:bc9bac1f0fc5e301d30323',
  messagingSenderId: '163835260058',
  projectId: 'farzandim-mvp',
  authDomain: 'farzandim-mvp.firebaseapp.com',
  databaseURL:
      'https://farzandim-mvp-default-rtdb.asia-southeast1.firebasedatabase.app',
  storageBucket: 'farzandim-mvp.firebasestorage.app',
);

/// Firebase init — barcha platformalarda. Butun blok try/catch bilan: init
/// muvaffaqiyatsiz bo'lsa ham (masalan tarmoqsiz) ilova baribir ishga tushadi.
/// MUHIM: web'da `DefaultFirebaseOptions.currentPlatform` SINXRON throw qilardi
/// va u `initializeApp` argumenti bo'lgani uchun `.catchError` uni tutmasdi →
/// `main()` yiqilib, web app umuman yuklanmasdi. Endi web'da `_webFirebaseOptions`
/// ishlatiladi (currentPlatform umuman chaqirilmaydi).
Future<void> _initFirebase() async {
  try {
    await Firebase.initializeApp(
      options: kIsWeb
          ? _webFirebaseOptions
          : DefaultFirebaseOptions.currentPlatform,
    );
    // Data-only FCM background handler ('location_wake') — mobil'da. Web'da
    // service worker + VAPID kerak, hozircha o'tkazib yuboramiz.
    if (!kIsWeb) {
      try {
        FirebaseMessaging.onBackgroundMessage(fcmBackgroundHandler);
      } catch (e) {
        debugPrint('[DEV] FCM background handler skipped: $e');
      }
    }
  } catch (e) {
    debugPrint('[DEV] Firebase init skipped: $e');
  }
}

class ChildApp extends ConsumerWidget {
  const ChildApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(routerProvider);

    // Sprint 4.4.8: FCM token Backend'ga register — Backend voice/video
    // push yuborganda Child App qabul qilish uchun.
    ref.watch(fcmInitializerProvider);

    // Sprint 4.4.11: Socket.io lifecycle — pairing state'ga listen
    // qilib avtomatik connect/disconnect (paired → connect).
    ref.watch(socketLifecycleProvider);

    // Bloklash overlay'idagi "Ruxsat so'rash" — native ilovani ochganda
    // kutilayotgan so'rovni backend'ga yuboradi (+ unlock bridge'ni tirik
    // qiladi, app ochiq paytdagi onUnlockRequested push'lari uchun).
    ref.watch(unlockPendingCheckProvider);

    // Ilova tili bola hisobiga yoziladi (maktab so'rovnomasi va testlari shu
    // tilda keladi) — ulangandan keyin va til almashganda.
    ref.watch(languageSyncProvider);

    // Sprint 4.4.28: app startup'da Backend'dan version tekshirish.
    // Force update kerak bo'lsa modal dialog ochish.
    // Birinchi qiymat — ref.watch (initial), keyingilari — ref.listen.
    final initialStatus = ref.watch(appUpdateProvider).valueOrNull;
    if (initialStatus != null &&
        initialStatus.state == UpdateState.forceUpdateRequired) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final navContext = router.routerDelegate.navigatorKey.currentContext;
        if (navContext != null) {
          ForceUpdateDialog.show(navContext, initialStatus);
        }
      });
    }
    ref.listen<AsyncValue<AppUpdateStatus>>(appUpdateProvider, (
      previous,
      next,
    ) {
      final status = next.valueOrNull;
      if (status == null) return;
      if (status.state != UpdateState.forceUpdateRequired) return;
      final navContext = router.routerDelegate.navigatorKey.currentContext;
      if (navContext == null) return;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        ForceUpdateDialog.show(navContext, status);
      });
    });

    // Sprint UI.4: theme mode Settings'dan keladi (light/dark/system).
    final themeMode = ref.watch(themeModeProvider);

    // ── Til reaktivligi: locale → router refresh ──────────────────────
    // context.setLocale() faqat easy_localization holatini yangilaydi;
    // go_router sahifalarni cache qiladi (Navigator GlobalKey), shuning uchun
    // til almashganda cache'langan ekran (Profil badge'lari va h.k.) eski
    // tilda qolardi. Joriy locale'ni provider'ga sinxronlab, router refresh
    // orqali joriy sahifani QAYTA quramiz.
    final localeCode = context.locale.languageCode;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final localeNotifier = ref.read(localeRefreshProvider.notifier);
      if (localeNotifier.state != localeCode) {
        localeNotifier.state = localeCode;
      }
      // Server bilan til sinxronizatsiyasi (`languageSyncProvider`).
      final languageNotifier = ref.read(appLanguageProvider.notifier);
      if (languageNotifier.state != localeCode) {
        languageNotifier.state = localeCode;
      }
    });

    return MaterialApp.router(
      title: 'Parvoz Growth',
      debugShowCheckedModeBanner: false,
      // Sprint UI.1: Light theme asosiy (Duolingo-style), dark fallback.
      theme: AppTheme.lightTheme,
      darkTheme: AppTheme.darkTheme,
      themeMode: themeMode,
      routerConfig: router,
      // Til o'zgarganda sahifa subtree'sini qayta quramiz (key o'zgaradi →
      // remount). go_router sahifalarni cache qilgani uchun oddiy rebuild
      // yetmaydi: locale key'da bo'lmasa til almashganda eski tilda qolib,
      // bir "refresh" talab qilardi. Route stack saqlanadi.
      builder: (context, child) => AppLockGate(
        lock: AppLock.instance,
        child: KeyedSubtree(
          key: ValueKey(context.locale.languageCode),
          child: G5TextScale(child: child ?? const SizedBox.shrink()),
        ),
      ),
      // easy_localization delegate va supportedLocales —
      // `EasyLocalization` widget'idan keladi (yuqorida wrap qilingan).
      localizationsDelegates: context.localizationDelegates,
      supportedLocales: context.supportedLocales,
      locale: context.locale,
    );
  }
}
