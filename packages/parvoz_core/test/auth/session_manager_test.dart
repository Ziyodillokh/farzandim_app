import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fakes.dart';
import '../support/software_device_key.dart';

const _activate = '/school/auth/mobile/activate';
const _login = '/school/auth/mobile/login';
const _refresh = '/school/auth/mobile/refresh';

void main() {
  late FakeHttp http;
  late SoftwareDeviceKey key;

  setUp(() {
    http = FakeHttp();
    key = SoftwareDeviceKey();
  });

  /// Avval ulangan telefon: saqlangan sessiya va mavjud kalit.
  Future<(ParvozCore, MemorySessionStore)> signedIn({
    Duration refreshTimeout = const Duration(seconds: 5),
    Duration nativeTimeout = const Duration(seconds: 5),
  }) async {
    await key.publicKey();
    final store = signedInStore();
    final core = buildCore(
      http: http,
      store: store,
      key: key,
      refreshTimeout: refreshTimeout,
      nativeTimeout: nativeTimeout,
    );
    return (core, store);
  }

  group('ulanish va kirish', () {
    test('kod bilan ulanish: qurilma maʼlumoti yuboriladi, sessiya saqlanadi, SessionStarted', () async {
      final store = MemorySessionStore();
      final core = buildCore(http: http, store: store, key: key);
      http.on('POST', _activate, (_) => FakeResponse(200, grantJson()));
      final started = core.session.events.firstWhere((event) => event is SessionStarted);

      final grant = await core.session.activate('  abcd-efg-hjk ');

      final request = http.to('POST', _activate).single;
      expect(request.json['code'], 'abcd-efg-hjk');
      expect(request.json['device'], {
        'publicKey': await key.publicKey(),
        'platform': 'ANDROID',
        'name': 'Redmi Note 12',
        'appVersion': '1.0.0+5',
      });
      expect(request.header('Authorization'), isNull);
      expect(request.header('Idempotency-Key'), isNull);
      expect(request.header('X-App-Version'), '1.0.0+5');
      expect(store.value?.sessionId, 'sid-1');
      expect(store.value?.refreshToken, 'sid-1.secret-1');
      expect(grant.me['scope'], 'OWN_CLASS');
      expect(await started, isA<SessionStarted>().having((e) => e.sessionId, 'sessionId', 'sid-1'));
      // Access token xotirada — refresh so'ralmaydi.
      expect(await core.session.accessToken(), 'access-1');
      expect(http.to('POST', _refresh), isEmpty);
    });

    test("zaxira kirish: login, parol, 2FA va qurilma bitta so'rovda", () async {
      final core = buildCore(http: http, key: key);
      http.on('POST', _login, (_) => FakeResponse(200, grantJson()));

      await core.session.login(
        const LoginCredentials(
          school: ' 24-maktab ',
          username: 'n.rahimova ',
          password: 'Parol-2026',
          totp: ' 123456 ',
        ),
      );

      final body = http.to('POST', _login).single.json;
      expect(body['school'], '24-maktab');
      expect(body['username'], 'n.rahimova');
      expect(body['password'], 'Parol-2026');
      expect(body['totp'], '123456');
      expect((body['device']! as Map)['platform'], 'ANDROID');
    });

    test('kod xatosi — kod bilan RequestFailure, hech narsa saqlanmaydi', () async {
      final store = MemorySessionStore();
      final core = buildCore(http: http, store: store, key: key);
      http.on('POST', _activate, (_) => FakeResponse(401, errorJson(401, ApiErrorCode.activationUsed)));

      await expectLater(
        core.session.activate('ABCD-EFG-HJK'),
        throwsA(isA<RequestFailure>().having((f) => f.code, 'code', ApiErrorCode.activationUsed)),
      );
      expect(store.value, isNull);
    });

    test("javobda sessiya bo'lmasa — ProtocolFailure", () async {
      final core = buildCore(http: http, key: key);
      http.on('POST', _activate, (_) => FakeResponse(200, grantJson(refresh: null)));

      await expectLater(core.session.activate('ABCD-EFG-HJK'), throwsA(isA<ProtocolFailure>()));
    });
  });

  group('refresh', () {
    test('imzolangan kanonik matn; yangi token avval omborga yoziladi', () async {
      final (core, store) = await signedIn();
      http.on('POST', _refresh, (_) => FakeResponse(200, grantJson(access: 'access-2', refresh: 'sid-1.secret-2')));

      expect(await core.session.accessToken(), 'access-2');

      final body = http.to('POST', _refresh).single.json;
      final timestamp = body['timestamp']! as int;
      final nonce = body['nonce']! as String;
      expect(body['refreshToken'], 'sid-1.secret-1');
      expect(nonce, matches(RegExp(r'^[A-Za-z0-9_-]{22}$')));
      expect((timestamp - DateTime.now().millisecondsSinceEpoch).abs(), lessThan(5000));
      final canonical = 'parvoz-ustoz-refresh/v1\nsid-1\n$timestamp\n$nonce';
      expect(key.signedMessages, [canonical]);
      expect(key.verify(canonical, body['signature']! as String), isTrue);
      expect(store.log, ['write:sid-1.secret-2']);
      expect(store.value?.refreshToken, 'sid-1.secret-2');
    });

    test("yutqazgan parallel refresh (refreshToken yo'q) — saqlangan token o'zgarmaydi", () async {
      final (core, store) = await signedIn();
      http.on('POST', _refresh, (_) => FakeResponse(200, grantJson(access: 'access-2', refresh: null)));

      expect(await core.session.accessToken(), 'access-2');
      expect(store.log, isEmpty);
      expect(store.value?.refreshToken, 'sid-1.secret-1');
    });

    test("bir vaqtda bitta refresh: 5 ta parallel so'rov bitta refresh'ni kutadi", () async {
      final (core, _) = await signedIn();
      http.on(
        'POST',
        _refresh,
        (_) => FakeResponse(200, grantJson(access: 'access-2'), const Duration(milliseconds: 40)),
      );

      final tokens = await Future.wait(List.generate(5, (_) => core.session.accessToken()));

      expect(tokens.toSet(), {'access-2'});
      expect(http.to('POST', _refresh), hasLength(1));
    });

    test('REPLAY — yangi nonce bilan; CLOCK_SKEW — server soati bilan qayta imzolanadi', () async {
      final (core, _) = await signedIn();
      final serverTime = DateTime.now().add(const Duration(minutes: 10)).millisecondsSinceEpoch;
      var attempt = 0;
      http.on('POST', _refresh, (_) {
        attempt++;
        return switch (attempt) {
          1 => FakeResponse(401, errorJson(401, ApiErrorCode.replay)),
          2 => FakeResponse(401, errorJson(401, ApiErrorCode.clockSkew, {'serverTime': serverTime})),
          _ => FakeResponse(200, grantJson(access: 'access-2', refresh: 'sid-1.secret-2')),
        };
      });

      expect(await core.session.accessToken(), 'access-2');

      final bodies = http.to('POST', _refresh).map((r) => r.json).toList();
      expect(bodies, hasLength(3));
      expect(bodies.map((b) => b['nonce']).toSet(), hasLength(3));
      expect(bodies.last['timestamp']! as int, greaterThan(serverTime - 5000));
      expect(core.clock.offset.inMinutes, inInclusiveRange(9, 10));
    });

    test('takroriy REPLAY cheksiz aylanmaydi', () async {
      final (core, store) = await signedIn();
      http.on('POST', _refresh, (_) => FakeResponse(401, errorJson(401, ApiErrorCode.replay)));

      await expectLater(core.session.accessToken(), throwsA(isA<RequestFailure>()));
      expect(http.to('POST', _refresh), hasLength(3));
      expect(store.value, isNotNull);
    });

    for (final (code, reason) in [
      (ApiErrorCode.sessionRevoked, SessionEndReason.revoked),
      (ApiErrorCode.sessionExpired, SessionEndReason.expired),
      (ApiErrorCode.deviceSignatureInvalid, SessionEndReason.deviceMismatch),
    ]) {
      test("$code — to'liq tozalash va ulanish ekrani (${reason.name})", () async {
        final (core, store) = await signedIn();
        var cacheWiped = false;
        core.wipe.register('cache', () async => cacheWiped = true);
        http.on('POST', _refresh, (_) => FakeResponse(401, errorJson(401, code)));
        final ended = core.session.events.firstWhere((event) => event is SessionEnded);

        await expectLater(
          core.session.accessToken(),
          throwsA(isA<SessionEndedFailure>().having((f) => f.reason, 'reason', reason)),
        );
        expect(store.value, isNull);
        expect(key.deletes, 1);
        expect(cacheWiped, isTrue);
        expect(core.session.sessionId, isNull);
        expect(await ended, isA<SessionEnded>().having((e) => e.reason, 'reason', reason));
      });
    }

    test("kutish muddati o'tsa — so'rov bekor, kech kelgan javob saqlanmaydi", () async {
      final (core, store) = await signedIn(refreshTimeout: const Duration(milliseconds: 50));
      http.on(
        'POST',
        _refresh,
        (_) => FakeResponse(200, grantJson(access: 'late', refresh: 'sid-1.late'), const Duration(milliseconds: 200)),
      );

      await expectLater(core.session.accessToken(), throwsA(isA<NetworkFailure>()));
      await Future<void>.delayed(const Duration(milliseconds: 300));

      expect(store.log, isEmpty);
      expect(store.value?.refreshToken, 'sid-1.secret-1');
    });

    test("to'siq (MOBILE_NO_ASSIGNMENT) — SessionBlocked, sessiya saqlanadi", () async {
      final (core, store) = await signedIn();
      http.on('POST', _refresh, (_) => FakeResponse(403, errorJson(403, ApiErrorCode.mobileNoAssignment)));
      final blocked = core.session.events.firstWhere((event) => event is SessionBlocked);

      await expectLater(core.session.accessToken(), throwsA(isA<BlockedFailure>()));
      expect((await blocked as SessionBlocked).code, ApiErrorCode.mobileNoAssignment);
      expect(store.value, isNotNull);
      expect(key.deletes, 0);
    });

    test("saqlangan sessiya yo'q — tarmoqsiz SessionEndedFailure, kalit o'chirilmaydi", () async {
      await key.publicKey();
      final core = buildCore(http: http, key: key);

      await expectLater(
        core.session.accessToken(),
        throwsA(isA<SessionEndedFailure>().having((f) => f.reason, 'reason', SessionEndReason.notSignedIn)),
      );
      expect(http.requests, isEmpty);
      expect(key.exists, isTrue);
      expect(key.deletes, 0);
    });

    test("kalit yo'q (NO_KEY) — bu qurilmada davom etib bo'lmaydi: tozalash, deviceMismatch", () async {
      final (core, store) = await signedIn();
      key.failSignWith = 'NO_KEY';

      await expectLater(
        core.session.accessToken(),
        throwsA(isA<SessionEndedFailure>().having((f) => f.reason, 'reason', SessionEndReason.deviceMismatch)),
      );
      expect(store.value, isNull);
      expect(http.requests, isEmpty);
    });

    test('boshqa kalit xatosi — DeviceFailure, sessiya saqlanadi', () async {
      final (core, store) = await signedIn();
      key.failSignWith = 'KEYSTORE_ERROR';

      await expectLater(
        core.session.accessToken(),
        throwsA(isA<DeviceFailure>().having((f) => f.code, 'code', 'KEYSTORE_ERROR')),
      );
      expect(store.value, isNotNull);
      expect(key.deletes, 0);
    });

    test("osilib qolgan chip — TIMEOUT, keyingi so'rovlar ham abadiy kutmaydi", () async {
      final (core, store) = await signedIn(nativeTimeout: const Duration(milliseconds: 50));
      key.signDelay = const Duration(seconds: 1);

      await expectLater(
        core.session.accessToken(),
        throwsA(isA<DeviceFailure>().having((f) => f.code, 'code', 'TIMEOUT')),
      );
      key.signDelay = Duration.zero;
      http.on('POST', _refresh, (_) => FakeResponse(200, grantJson(access: 'access-2')));
      expect(await core.session.accessToken(), 'access-2');
      expect(store.value, isNotNull);
    });

    test(
      "refresh paytida kelgan tozalash navbatda kutadi va refresh tugagach bajariladi — omborda qoldiq yo'q",
      () async {
        final (core, store) = await signedIn();
        http.on(
          'POST',
          _refresh,
          (_) => FakeResponse(
            200,
            grantJson(access: 'access-2', refresh: 'sid-1.secret-2'),
            const Duration(milliseconds: 80),
          ),
        );

        final pending = core.session.accessToken();
        await Future<void>.delayed(const Duration(milliseconds: 10));
        final wiped = await core.session.endSession(SessionEndReason.remoteWipe);

        expect(await pending, 'access-2');
        expect(wiped, isTrue);
        expect(store.log, ['write:sid-1.secret-2', 'clear']);
        expect(store.value, isNull);
        expect(core.session.sessionId, isNull);
        await expectLater(core.session.accessToken(), throwsA(isA<SessionEndedFailure>()));
      },
    );
  });

  group('navbat: ulanish va tozalash poygalari', () {
    test("ulanish paytida kelgan ESKI sessiyaning tozalash pushi yangi sessiya va kalitni o'chirmaydi", () async {
      final (core, store) = await signedIn();
      final keyBefore = await key.publicKey();
      http.on(
        'POST',
        _activate,
        (_) => FakeResponse(
          200,
          grantJson(sessionId: 'sid-2', refresh: 'sid-2.secret-1'),
          const Duration(milliseconds: 60),
        ),
      );

      final activation = core.session.activate('ABCD-EFG-HJK');
      await Future<void>.delayed(const Duration(milliseconds: 10));
      final push = core.push.handle({'type': PushTypes.sessionWipe, 'sessionId': 'sid-1'});

      await activation;
      expect(await push, isA<PushIgnored>());
      expect(store.value?.sessionId, 'sid-2');
      expect(key.deletes, 0);
      expect(await key.publicKey(), keyBefore);
    });

    test(
      "ulanish paytidagi tokensiz so'rov kalitni o'chirmaydi — ulanishni kutib, yangi sessiya bilan davom etadi",
      () async {
        await key.publicKey();
        final store = MemorySessionStore();
        final core = buildCore(http: http, store: store, key: key);
        http
          ..on(
            'POST',
            _activate,
            (_) => FakeResponse(200, grantJson(access: 'access-new'), const Duration(milliseconds: 60)),
          )
          ..on('PUT', '/school/auth/mobile/push-token', (_) => const FakeResponse(204));

        final activation = core.session.activate('ABCD-EFG-HJK');
        await Future<void>.delayed(const Duration(milliseconds: 10));
        final stray = core.api.put('/school/auth/mobile/push-token', data: {'token': 't'});

        await activation;
        await stray;
        expect(key.deletes, 0);
        expect(http.to('PUT', '/school/auth/mobile/push-token').single.header('Authorization'), 'Bearer access-new');
        expect(http.to('POST', _refresh), isEmpty);
      },
    );

    test("ikki marta bosilgan «Ulanish» — bitta so'rov", () async {
      final core = buildCore(http: http, key: key);
      http.on('POST', _activate, (_) => FakeResponse(200, grantJson(), const Duration(milliseconds: 30)));

      await Future.wait([core.session.activate('ABCD-EFG-HJK'), core.session.activate('ABCD-EFG-HJK')]);

      expect(http.to('POST', _activate), hasLength(1));
    });

    test("restore: sessiya yo'q bo'lsa qoldiqlar tozalanadi; xotirada sessiya bo'lsa SessionEnded", () async {
      final (core, store) = await signedIn();
      var cacheWipes = 0;
      core.wipe.register('cache', () async => cacheWipes++);
      expect(await core.session.restore(), isTrue);
      expect(cacheWipes, 0);

      // Fon isolate'i tozaladi: ombor bo'sh, bu isolate xotirasida esa sessiya bor.
      await store.clear();
      final ended = core.session.events.firstWhere((event) => event is SessionEnded);
      expect(await core.session.restore(), isFalse);
      expect(cacheWipes, 1);
      expect(core.session.sessionId, isNull);
      expect((await ended as SessionEnded).reason, SessionEndReason.remoteWipe);
    });
  });

  group('chiqish', () {
    test("serverdagi o'z sessiyasi yopiladi, keyin qurilma tozalanadi", () async {
      final (core, store) = await signedIn();
      http
        ..on('POST', _refresh, (_) => FakeResponse(200, grantJson(access: 'access-2')))
        ..on('DELETE', '/school/auth/sessions/sid-1', (_) => const FakeResponse(204));
      final ended = core.session.events.firstWhere((event) => event is SessionEnded);

      await core.session.signOut();

      expect(http.to('DELETE', '/school/auth/sessions/sid-1').single.header('Authorization'), 'Bearer access-2');
      expect(store.value, isNull);
      expect(key.deletes, 1);
      expect((await ended as SessionEnded).reason, SessionEndReason.signedOut);
    });

    test('ilova qulfi chiqarsa — server sessiyasi yopiladi, sabab lockFailed', () async {
      final (core, store) = await signedIn();
      http
        ..on('POST', _refresh, (_) => FakeResponse(200, grantJson(access: 'access-2')))
        ..on('DELETE', '/school/auth/sessions/sid-1', (_) => const FakeResponse(204));
      final ended = core.session.events.firstWhere((event) => event is SessionEnded);

      await core.session.signOut(reason: SessionEndReason.lockFailed);

      expect(http.to('DELETE', '/school/auth/sessions/sid-1'), hasLength(1));
      expect(store.value, isNull);
      expect(key.deletes, 1);
      expect((await ended as SessionEnded).reason, SessionEndReason.lockFailed);
    });

    test("ombor o'qilmasa ham chiqish xato tashlamaydi", () async {
      final store = MemorySessionStore(signedInStore().value)..readError = PlatformException(code: 'KEYCHAIN_LOCKED');
      final core = buildCore(http: http, store: store, key: key);

      await expectLater(core.session.signOut(), completes);
      expect(http.to('DELETE', '/school/auth/sessions/sid-1'), isEmpty);
    });

    test("sessiya refresh'da tugagan bo'lsa — chiqish takroriy tozalash va hodisa chiqarmaydi", () async {
      final (core, store) = await signedIn();
      http.on('POST', _refresh, (_) => FakeResponse(401, errorJson(401, ApiErrorCode.sessionRevoked)));
      final events = <SessionEvent>[];
      final subscription = core.session.events.listen(events.add);

      await core.session.signOut();
      await Future<void>.delayed(Duration.zero);
      await subscription.cancel();

      expect(events.whereType<SessionEnded>().map((e) => e.reason), [SessionEndReason.revoked]);
      expect(store.value, isNull);
      expect(key.deletes, 1);
    });

    test('server javob bermasa ham qurilma tozalanadi', () async {
      final (core, store) = await signedIn();
      http
        ..on('POST', _refresh, (_) => FakeResponse(200, grantJson(access: 'access-2')))
        ..on('DELETE', '/school/auth/sessions/sid-1', (_) => FakeResponse(500, errorJson(500, 'INTERNAL')));

      await core.session.signOut();

      expect(store.value, isNull);
      expect(key.deletes, 1);
    });
  });

  test('restore va storedSessionId — tarmoqsiz', () async {
    final (core, _) = await signedIn();

    expect(core.session.sessionId, isNull);
    expect(await core.session.restore(), isTrue);
    expect(core.session.sessionId, 'sid-1');
    expect(await core.session.storedSessionId(), 'sid-1');
    expect(http.requests, isEmpty);
  });
}
