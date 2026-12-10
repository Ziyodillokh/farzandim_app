import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fakes.dart';
import '../support/software_device_key.dart';

const _refresh = '/school/auth/mobile/refresh';

void main() {
  late FakeHttp http;
  late ParvozCore core;
  var refreshes = 0;

  setUp(() async {
    http = FakeHttp();
    refreshes = 0;
    final key = SoftwareDeviceKey();
    await key.publicKey();
    core = buildCore(http: http, store: signedInStore(), key: key);
    http.on('POST', _refresh, (_) {
      refreshes++;
      return FakeResponse(200, grantJson(access: 'access-$refreshes'), const Duration(milliseconds: 20));
    });
  });

  test("token, versiya va yozish so'roviga Idempotency-Key; GET da kalit yo'q", () async {
    http
      ..on('GET', '/school/auth/me', (_) => const FakeResponse(200, {'ok': true}))
      ..on('POST', '/school/homework', (_) => const FakeResponse(201, {'id': 'hw-1'}));

    expect(await core.api.get('/school/auth/me'), {'ok': true});
    expect(await core.api.post('/school/homework', data: {'title': 'x'}), {'id': 'hw-1'});

    final get = http.to('GET', '/school/auth/me').single;
    final post = http.to('POST', '/school/homework').single;
    expect(get.header('Authorization'), 'Bearer access-1');
    expect(get.header('X-App-Version'), '1.0.0+5');
    expect(get.header('Idempotency-Key'), isNull);
    expect(post.header('Idempotency-Key'), matches(RegExp(r'^[A-Za-z0-9_-]{32}$')));
    expect(post.json, {'title': 'x'});
  });

  test("401 — bitta refresh va so'rov o'sha Idempotency-Key bilan bir marta qayta yuboriladi", () async {
    await core.session.accessToken();
    var calls = 0;
    http.on('POST', '/school/homework', (_) {
      calls++;
      return calls == 1 ? FakeResponse(401, errorJson(401, 'UNAUTHORIZED')) : const FakeResponse(201, {'id': 'hw-1'});
    });

    expect(await core.api.post('/school/homework', data: {'title': 'x'}), {'id': 'hw-1'});

    final posts = http.to('POST', '/school/homework');
    expect(posts, hasLength(2));
    expect(posts.first.header('Idempotency-Key'), posts.last.header('Idempotency-Key'));
    expect(posts.first.header('Authorization'), 'Bearer access-1');
    expect(posts.last.header('Authorization'), 'Bearer access-2');
    expect(refreshes, 2);
  });

  test("ilova bergan Idempotency-Key — o'sha kalit har urinishda; bermasa — har so'rovga yangi", () async {
    http.on('POST', '/school/leader/announcements', (_) => const FakeResponse(201, {'id': 'a-1'}));
    final key = newIdempotencyKey();
    expect(key, matches(RegExp(r'^[A-Za-z0-9_-]{32}$')));

    await core.api.post('/school/leader/announcements', data: {'title': 'x'}, idempotencyKey: key);
    await core.api.post('/school/leader/announcements', data: {'title': 'x'}, idempotencyKey: key);
    await core.api.post('/school/leader/announcements', data: {'title': 'x'});

    final keys = [for (final post in http.to('POST', '/school/leader/announcements')) post.header('Idempotency-Key')];
    expect(keys, [key, key, isNot(key)]);
    expect(newIdempotencyKey(), isNot(key));
  });

  test("noto'g'ri Idempotency-Key — so'rov ketmaydi", () async {
    await expectLater(
      core.api.post('/school/leader/announcements', idempotencyKey: 'bad key!'),
      throwsA(isA<ArgumentError>()),
    );
    expect(http.to('POST', '/school/leader/announcements'), isEmpty);
  });

  test("parallel 401 lar bitta refresh'ni kutadi", () async {
    await core.session.accessToken();
    final seen = <String?>{};
    http.on('GET', '/school/feed', (request) {
      final auth = request.header('Authorization');
      seen.add(auth);
      return auth == 'Bearer access-1'
          ? FakeResponse(401, errorJson(401, 'UNAUTHORIZED'))
          : const FakeResponse(200, []);
    });

    await Future.wait(List.generate(4, (_) => core.api.get('/school/feed')));

    expect(refreshes, 2);
    expect(seen, {'Bearer access-1', 'Bearer access-2'});
  });

  test('qayta yuborilgandan keyingi 401 aylanib qolmaydi', () async {
    http.on('GET', '/school/feed', (_) => FakeResponse(401, errorJson(401, 'UNAUTHORIZED')));

    await expectLater(
      core.api.get('/school/feed'),
      throwsA(isA<RequestFailure>().having((f) => f.statusCode, 'status', 401)),
    );
    expect(http.to('GET', '/school/feed'), hasLength(2));
  });

  test("to'siq — BlockedFailure va SessionBlocked hodisasi", () async {
    http.on('GET', '/school/feed', (_) => FakeResponse(403, errorJson(403, ApiErrorCode.appDisabled)));
    final blocked = core.session.events.firstWhere((event) => event is SessionBlocked);

    await expectLater(core.api.get('/school/feed'), throwsA(isA<BlockedFailure>()));
    expect((await blocked as SessionBlocked).code, ApiErrorCode.appDisabled);
  });

  test('426 — UpdateRequiredFailure va UpdateRequired hodisasi', () async {
    http.on(
      'GET',
      '/school/feed',
      (_) => FakeResponse(
        426,
        errorJson(426, ApiErrorCode.updateRequired, {'minVersion': '1.2.0', 'storeUrl': 'https://x'}),
      ),
    );
    final update = core.session.events.firstWhere((event) => event is UpdateRequired);

    await expectLater(
      core.api.get('/school/feed'),
      throwsA(isA<UpdateRequiredFailure>().having((f) => f.minVersion, 'minVersion', '1.2.0')),
    );
    expect((await update as UpdateRequired).storeUrl, 'https://x');
  });

  test('forma xatosi — maydon va xabar ajratiladi', () async {
    http.on(
      'POST',
      '/school/homework',
      (_) =>
          const FakeResponse(400, {'statusCode': 400, 'code': 'VALIDATION', 'message': 'title: errors.form.required'}),
    );

    await expectLater(
      core.api.post('/school/homework', data: {}),
      throwsA(
        isA<ValidationFailure>()
            .having((f) => f.field, 'field', 'title')
            .having((f) => f.message, 'message', 'errors.form.required'),
      ),
    );
  });

  test("tarmoq yo'q — NetworkFailure", () async {
    http.on('GET', '/school/feed', (_) => throw const SocketException('offline'));

    await expectLater(core.api.get('/school/feed'), throwsA(isA<NetworkFailure>()));
  });

  test("ikkilik javob (chek rasmi) — baytlar o'zgarishsiz, token bilan; 401 dan keyin qayta so'raladi", () async {
    await core.session.accessToken();
    final image = Uint8List.fromList([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3]);
    var calls = 0;
    http.on('GET', '/school/leader/payments/verifications/v1/receipt', (_) {
      calls++;
      return calls == 1 ? FakeResponse(401, errorJson(401, 'UNAUTHORIZED')) : FakeResponse(200, image);
    });

    expect(await core.api.getBytes('/school/leader/payments/verifications/v1/receipt'), image);
    final requests = http.to('GET', '/school/leader/payments/verifications/v1/receipt');
    expect(requests, hasLength(2));
    expect(requests.last.header('Authorization'), 'Bearer access-2');
  });

  test("ikkilik so'rov xatosi — JSON tanasidagi kod bilan; bo'sh javob — ProtocolFailure", () async {
    http
      ..on('GET', '/school/receipt/a', (_) => FakeResponse(403, errorJson(403, 'MOBILE_LEADER_ONLY')))
      ..on('GET', '/school/receipt/b', (_) => FakeResponse(200, Uint8List(0)));

    await expectLater(
      core.api.getBytes('/school/receipt/a'),
      throwsA(isA<RequestFailure>().having((f) => f.code, 'code', 'MOBILE_LEADER_ONLY')),
    );
    await expectLater(core.api.getBytes('/school/receipt/b'), throwsA(isA<ProtocolFailure>()));
  });
}
