import 'dart:async';

import 'package:dio/dio.dart';
import 'package:farzandim_child/core/auth/session_events.dart';
import 'package:farzandim_child/core/auth/token_storage.dart';
import 'package:farzandim_child/core/network/dio_client.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fake_http_adapter.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late TokenStorage storage;
  late List<SessionRevoked> events;
  late StreamSubscription<SessionRevoked> sub;

  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    storage = TokenStorage();
    events = [];
    sub = SessionEvents.revoked.listen(events.add);
  });

  tearDown(() => sub.cancel());

  Dio dioWith(FakeHttpAdapter adapter) =>
      createBackendDio(storage)..httpClientAdapter = adapter;

  test(
    'refresh rejected with 401 clears tokens and reports revocation',
    () async {
      await storage.saveTokens(accessToken: 'old', refreshToken: 'r1');
      final adapter = FakeHttpAdapter((_) => (401, {'message': 'revoked'}));

      await expectLater(
        dioWith(adapter).get<dynamic>('/children/me'),
        throwsA(isA<DioException>()),
      );
      await Future<void>.delayed(Duration.zero);

      expect(adapter.requestedPaths, ['/children/me', '/auth/refresh']);
      expect(await storage.hasValidSession(), isFalse);
      expect(await storage.isSessionDefinitelyMissing(), isTrue);
      expect(events, hasLength(1));
    },
  );

  test('401 with no refresh token at all reports revocation', () async {
    final adapter = FakeHttpAdapter((_) => (401, null));

    await expectLater(
      dioWith(adapter).get<dynamic>('/children/me'),
      throwsA(isA<DioException>()),
    );
    await Future<void>.delayed(Duration.zero);

    expect(adapter.requestedPaths, ['/children/me']);
    expect(events, hasLength(1));
  });

  test('temporary refresh failure keeps the session', () async {
    await storage.saveTokens(accessToken: 'old', refreshToken: 'r1');
    final adapter = FakeHttpAdapter(
      (o) => o.path == '/auth/refresh' ? (503, null) : (401, null),
    );

    await expectLater(
      dioWith(adapter).get<dynamic>('/children/me'),
      throwsA(isA<DioException>()),
    );
    await Future<void>.delayed(Duration.zero);

    expect(await storage.hasValidSession(), isTrue);
    expect(events, isEmpty);
  });

  test('event carries the account scope and the server reason', () async {
    await storage.saveTokens(accessToken: 'owner', refreshToken: 'owner-r');
    final guest = TokenStorage(keyPrefix: 'acct_c9_');
    await guest.saveTokens(accessToken: 'old', refreshToken: 'r1');
    final adapter = FakeHttpAdapter(
      (o) => o.path == '/auth/refresh'
          ? (401, {'code': 'SESSION_REVOKED', 'reason': 'RECOVERED'})
          : (401, null),
    );

    await expectLater(
      (createBackendDio(guest)..httpClientAdapter = adapter).get<dynamic>(
        '/children/me',
      ),
      throwsA(isA<DioException>()),
    );
    await Future<void>.delayed(Duration.zero);

    expect(events.single.scope, 'acct_c9_');
    expect(events.single.isOwner, isFalse);
    expect(events.single.reason, 'RECOVERED');
    // Qurilma egasining tokenlariga tegilmaydi.
    expect(await storage.readRefreshToken(), 'owner-r');
    expect(await guest.readRefreshToken(), isNull);
  });
}
