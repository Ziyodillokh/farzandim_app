// Test yordamchilari: xotiradagi sessiya ombori, yo'l bo'yicha javob beradigan HTTP adapteri va soxta qismlar bilan
// yig'ilgan [ParvozCore].

import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:parvoz_core/parvoz_core.dart';

import 'software_device_key.dart';

const testApp = AppInfo(platform: DevicePlatform.android, version: '1.0.0+5', deviceName: 'Redmi Note 12');

class MemorySessionStore implements SessionStore {
  MemorySessionStore([this.value]);

  StoredSession? value;

  /// O'qishda tashlanadigan xato (Keychain hali ochilmagan va h.k.).
  Exception? readError;

  /// Amallar ketma-ketligi: `write:<rt>`, `clear`.
  final log = <String>[];

  @override
  Future<StoredSession?> read() async {
    if (readError case final error?) throw error;
    return value;
  }

  @override
  Future<void> write(StoredSession session) async {
    log.add('write:${session.refreshToken}');
    value = session;
  }

  @override
  Future<void> clear() async {
    log.add('clear');
    value = null;
  }
}

final class RecordedRequest {
  const RecordedRequest(this.method, this.path, this.query, this.headers, this.body);

  final String method;

  /// `/api` siz: `/school/auth/mobile/refresh`.
  final String path;
  final Map<String, Object?> query;
  final Map<String, Object?> headers;
  final Object? body;

  Map<String, Object?> get json => (body! as Map).cast<String, Object?>();

  String? header(String name) => headers.entries
      .where((entry) => entry.key.toLowerCase() == name.toLowerCase())
      .map((entry) => '${entry.value}')
      .firstOrNull;
}

final class FakeResponse {
  const FakeResponse(this.status, [this.body, this.delay = Duration.zero]);

  final int status;
  final Object? body;

  /// Javob kechikishi (kutish muddati testlari uchun).
  final Duration delay;
}

typedef FakeHandler = FutureOr<FakeResponse> Function(RecordedRequest request);

class FakeHttp implements HttpClientAdapter {
  final requests = <RecordedRequest>[];
  final _routes = <String, FakeHandler>{};

  void on(String method, String path, FakeHandler handler) => _routes['$method $path'] = handler;

  List<RecordedRequest> to(String method, String path) =>
      requests.where((request) => request.method == method && request.path == path).toList();

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final bytes = requestStream == null ? <int>[] : await requestStream.expand((chunk) => chunk).toList();
    final path = options.uri.path.replaceFirst(RegExp('^/api'), '');
    final request = RecordedRequest(
      options.method,
      path,
      Map.of(options.uri.queryParameters),
      Map.of(options.headers),
      bytes.isEmpty ? null : jsonDecode(utf8.decode(bytes)),
    );
    requests.add(request);
    final handler = _routes['${options.method} $path'];
    final response = handler == null
        ? const FakeResponse(404, {'statusCode': 404, 'message': 'no route'})
        : await handler(request);
    if (response.delay > Duration.zero) {
      await Future.any([Future<void>.delayed(response.delay), ?cancelFuture]);
    }
    // Ikkilik tana (rasm) — o'zgarishsiz, rasm turi bilan.
    if (response.body case final Uint8List body) {
      return ResponseBody.fromBytes(
        body,
        response.status,
        headers: {
          Headers.contentTypeHeader: ['image/jpeg'],
        },
      );
    }
    return ResponseBody.fromString(
      response.body == null ? '' : jsonEncode(response.body),
      response.status,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

ParvozCore buildCore({
  required FakeHttp http,
  SessionStore? store,
  DeviceKey? key,
  DateTime Function()? now,
  Duration refreshTimeout = const Duration(seconds: 5),
  Duration nativeTimeout = const Duration(seconds: 5),
}) => ParvozCore.create(
  config: const ApiConfig(baseUrl: 'https://api.test/api'),
  app: testApp,
  store: store ?? MemorySessionStore(),
  deviceKey: key ?? SoftwareDeviceKey(),
  httpAdapter: http,
  now: now,
  refreshTimeout: refreshTimeout,
  nativeTimeout: nativeTimeout,
);

Map<String, Object?> grantJson({
  String access = 'access-1',
  String? refresh = 'sid-1.secret-1',
  String sessionId = 'sid-1',
}) => {
  'accessToken': access,
  'expiresIn': 900,
  'refreshToken': ?refresh,
  'sessionId': sessionId,
  'me': {
    'staff': {'id': 'stf-1', 'fullName': 'Rahimova Nigora'},
    'scope': 'OWN_CLASS',
  },
};

Map<String, Object?> errorJson(int status, String code, [Map<String, Object?> extra = const {}]) => {
  'statusCode': status,
  'code': code,
  'message': code,
  ...extra,
};

/// Saqlangan sessiyasi bor ombor.
MemorySessionStore signedInStore({String refresh = 'sid-1.secret-1'}) =>
    MemorySessionStore(StoredSession(sessionId: 'sid-1', refreshToken: refresh));
