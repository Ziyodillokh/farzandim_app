// Ilova testlari uchun haqiqiy `ParvozCore`: soxta server (HTTP adapter), xotiradagi ombor va soxta qurilma kaliti.

import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:parvoz_core/parvoz_core.dart';

typedef Reply = ({int status, Object? body});

class FakeServer implements HttpClientAdapter {
  FakeServer() {
    on('GET', '/school/mobile/config', () => (status: 200, body: config()));
    on('GET', '/school/auth/me', () => (status: 200, body: me()));
    on('GET', '/school/me/today', () => (status: 200, body: today()));
    on('GET', '/school/notifications/feed', () => (status: 200, body: <Object?>[]));
    on('GET', '/school/me/notify-prefs', () => (status: 200, body: notifyPrefs()));
  }

  /// `METHOD /path` — `/api` siz.
  final calls = <String>[];

  /// So'rov tanalari (`calls` bilan bir xil tartibda).
  final bodies = <Object?>[];

  /// So'rov query parametrlari (`calls` bilan bir xil tartibda).
  final queries = <Map<String, Object?>>[];
  final _routes = <String, FutureOr<Reply> Function()>{};

  /// Javob kechiktirilishi mumkin (`Completer`) — so'rov ketayotgan paytdagi holatni tekshirish uchun.
  void on(String method, String path, FutureOr<Reply> Function() reply) => _routes['$method $path'] = reply;

  int count(String method, String path) => calls.where((call) => call == '$method $path').length;

  /// Shu manzilga yuborilgan oxirgi so'rov tanasi.
  Map<String, Object?>? lastBody(String method, String path) {
    final index = calls.lastIndexOf('$method $path');
    final body = index < 0 ? null : bodies[index];
    return body is Map ? body.cast<String, Object?>() : null;
  }

  static Map<String, Object?> config({bool updateRequired = false}) => {
    'platform': 'ANDROID',
    'latest': '1.0.0',
    'minSupported': updateRequired ? '2.0.0' : '1.0.0',
    'updateRequired': updateRequired,
    'updateAvailable': updateRequired,
    'isForceUpdate': updateRequired,
    'releaseNotes': '',
    'storeUrl': null,
    'serverTime': DateTime.now().millisecondsSinceEpoch,
  };

  static Map<String, Object?> grant({String access = 'access-1', String sessionId = 'sid-1'}) => {
    'accessToken': access,
    'expiresIn': 900,
    'refreshToken': '$sessionId.secret',
    'sessionId': sessionId,
    'me': <String, Object?>{},
  };

  static Map<String, Object?> me({String name = 'Rahimova Nigora', String role = 'TEACHER'}) => {
    'staff': {'id': 'staff-1', 'fullName': name, 'role': role},
    'school': {'name': '24-maktab', 'code': 'MK24'},
    'scope': 'OWN_CLASS',
    'permissions': <String>[],
    'shells': ['TEACHER'],
  };

  /// `GET /school/me/today` — bitta hozirgi dars, navbatda 2 ta javobsiz xabar.
  static Map<String, Object?> today() => {
    'date': '2026-12-09',
    'dayOff': null,
    'lessons': [
      {
        'classId': 'class-1',
        'className': '5-A',
        'subject': 'Matematika',
        'room': '204',
        'periodNo': 2,
        'start': '09:00',
        'end': '09:45',
        'state': 'NOW',
      },
    ],
    'queue': {'unreadThreads': 2, 'toReview': 0, 'earlyExitsToDecide': null},
  };

  /// Sokin soatlar: maktab standarti, o'z sozlamasi yo'q.
  static Map<String, Object?> notifyPrefs({Map<String, Object?> prefs = const {}}) => {
    'school': {'quietFrom': '19:00', 'quietTo': '07:30', 'quietSunday': true, 'quietHolidays': true},
    'prefs': prefs,
  };

  static Reply error(int status, String code) => (status: status, body: {'statusCode': status, 'code': code});

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    await requestStream?.drain<void>();
    final call = '${options.method} ${options.uri.path.replaceFirst(RegExp('^/api'), '')}';
    calls.add(call);
    bodies.add(options.data);
    queries.add(Map.unmodifiable(options.uri.queryParameters));
    final reply = await _routes[call]?.call() ?? (status: 404, body: {'statusCode': 404});
    // Fayl (chek rasmi) — baytlar o'zgarishsiz.
    if (reply.body case final Uint8List bytes) {
      return ResponseBody.fromBytes(
        bytes,
        reply.status,
        headers: {
          Headers.contentTypeHeader: ['image/jpeg'],
        },
      );
    }
    return ResponseBody.fromString(
      reply.body == null ? '' : jsonEncode(reply.body),
      reply.status,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

class MemoryStore implements SessionStore {
  MemoryStore([this.value]);

  StoredSession? value;

  @override
  Future<StoredSession?> read() async => value;

  @override
  Future<void> write(StoredSession session) async => value = session;

  @override
  Future<void> clear() async => value = null;
}

class FakeKey implements DeviceKey {
  int deletes = 0;

  @override
  Future<String> publicKey() async => 'BFAKEKEY';

  @override
  Future<Uint8List> sign(Uint8List message) async => Uint8List.fromList([0x30, 0x00]);

  @override
  Future<void> delete() async => deletes++;
}

ParvozCore fakeCore(FakeServer server, {SessionStore? store, DeviceKey? key}) => ParvozCore.create(
  config: const ApiConfig(baseUrl: 'https://api.test/api'),
  app: const AppInfo(platform: DevicePlatform.android, version: '1.0.0+1', deviceName: 'Test'),
  store: store ?? MemoryStore(),
  deviceKey: key ?? FakeKey(),
  httpAdapter: server,
);
