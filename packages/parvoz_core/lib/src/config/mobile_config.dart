// `GET /school/mobile/config` (TZ U09): yangilash shartmi va server vaqti. Ilova har ishga tushishda chaqiradi; javobdagi
// `serverTime` darhol soat farqiga yoziladi (refresh imzosi uchun).

import 'package:dio/dio.dart';
import 'package:parvoz_core/src/config/app_info.dart';
import 'package:parvoz_core/src/config/server_clock.dart';
import 'package:parvoz_core/src/net/api_failure.dart';
import 'package:parvoz_core/src/net/http.dart';
import 'package:parvoz_core/src/net/json_reader.dart';

final class MobileConfig {
  const MobileConfig({
    required this.latest,
    required this.minSupported,
    required this.updateRequired,
    required this.updateAvailable,
    required this.isForceUpdate,
    required this.releaseNotes,
    required this.serverTime,
    this.storeUrl,
  });

  factory MobileConfig.fromJson(Map<String, Object?> json) => MobileConfig(
    latest: json.requireString('latest'),
    minSupported: json.requireString('minSupported'),
    updateRequired: json.requireBool('updateRequired'),
    updateAvailable: json.requireBool('updateAvailable'),
    isForceUpdate: json.requireBool('isForceUpdate'),
    releaseNotes: json.optionalString('releaseNotes') ?? '',
    storeUrl: json.optionalString('storeUrl'),
    serverTime: json.requireInt('serverTime'),
  );

  final String latest;
  final String minSupported;

  /// `true` — ilova ishlamaydi, «Yangilang» ekrani.
  final bool updateRequired;

  /// Yangi versiya bor (majburiy emas).
  final bool updateAvailable;
  final bool isForceUpdate;
  final String releaseNotes;
  final String? storeUrl;

  /// Server vaqti (ms).
  final int serverTime;
}

class ConfigApi {
  ConfigApi({required Dio dio, required AppInfo app, required ServerClock clock})
    : _dio = dio,
      _app = app,
      _clock = clock;

  final Dio _dio;
  final AppInfo _app;
  final ServerClock _clock;

  Future<MobileConfig> fetch() async {
    try {
      final response = await _dio.get<Object?>(
        '/school/mobile/config',
        queryParameters: {'platform': _app.platform.query, 'version': _app.version},
        options: Options(extra: {RequestFlags.skipAuth: true}),
      );
      final config = MobileConfig.fromJson(jsonObject(response.data, 'mobile config'));
      _clock.sync(config.serverTime);
      return config;
    } on DioException catch (error) {
      throw failureFromDio(error);
    }
  }
}
