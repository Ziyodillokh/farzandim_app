// Yadroni bir joyda yig'ish: ilova (va fon isolate'i) bitta [ParvozCore] yaratadi. Tobe qismlarni almashtirish mumkin
// (testlarda xotiradagi ombor, dasturiy kalit, soxta HTTP adapter).

import 'package:dio/dio.dart';
import 'package:parvoz_core/src/auth/auth_api.dart';
import 'package:parvoz_core/src/auth/refresh_signer.dart';
import 'package:parvoz_core/src/auth/session_manager.dart';
import 'package:parvoz_core/src/auth/session_store.dart';
import 'package:parvoz_core/src/config/app_info.dart';
import 'package:parvoz_core/src/config/mobile_config.dart';
import 'package:parvoz_core/src/config/server_clock.dart';
import 'package:parvoz_core/src/device/device_key.dart';
import 'package:parvoz_core/src/net/api_client.dart';
import 'package:parvoz_core/src/net/http.dart';
import 'package:parvoz_core/src/push/push_router.dart';
import 'package:parvoz_core/src/wipe/wipe_coordinator.dart';

final class ParvozCore {
  ParvozCore._({
    required this.api,
    required this.session,
    required this.config,
    required this.push,
    required this.wipe,
    required this.clock,
  });

  factory ParvozCore.create({
    required ApiConfig config,
    required AppInfo app,
    SessionStore? store,
    DeviceKey? deviceKey,
    HttpClientAdapter? httpAdapter,
    WipeErrorListener? onWipeError,
    DateTime Function()? now,
    Duration refreshTimeout = const Duration(seconds: 20),
    Duration nativeTimeout = const Duration(seconds: 10),
  }) {
    final clock = ServerClock(now: now);
    final dio = createDio(config, app, adapter: httpAdapter);
    final key = deviceKey ?? PlatformDeviceKey();
    final wipe = WipeCoordinator(onError: onWipeError);
    final session = SessionManager(
      api: AuthApi(dio),
      store: store ?? SecureSessionStore(),
      deviceKey: key,
      signer: RefreshSigner(key: key, clock: clock),
      clock: clock,
      wipe: wipe,
      app: app,
      now: now,
      refreshTimeout: refreshTimeout,
      nativeTimeout: nativeTimeout,
    );
    return ParvozCore._(
      api: ApiClient(dio: dio, session: session, clock: clock),
      session: session,
      config: ConfigApi(dio: dio, app: app, clock: clock),
      push: PushRouter(session),
      wipe: wipe,
      clock: clock,
    );
  }

  /// Maktab API (`/api/school/...`) — token va refresh bilan.
  final ApiClient api;
  final SessionManager session;

  /// `/mobile/config` — har ishga tushishda.
  final ConfigApi config;
  final PushRouter push;

  /// Ilova o'z tozalash qadamlarini shu yerga qo'shadi (kesh, rasmlar).
  final WipeCoordinator wipe;
  final ServerClock clock;
}
