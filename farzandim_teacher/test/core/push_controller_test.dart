import 'dart:async';

import 'package:farzandim_teacher/core/env/app_env.dart';
import 'package:farzandim_teacher/core/push/firebase_options.dart';
import 'package:farzandim_teacher/core/push/push_controller.dart';
import 'package:farzandim_teacher/core/push/push_transport.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';

class FakeTransport implements PushTransport {
  String? current = 'fcm-1';
  final refreshes = StreamController<String>.broadcast();
  final messages = StreamController<Map<String, Object?>>.broadcast();

  @override
  Future<String?> token() async => current;

  @override
  Stream<String> get onTokenRefresh => refreshes.stream;

  @override
  Stream<Map<String, Object?>> get onMessage => messages.stream;
}

void main() {
  late FakeServer server;
  late MemoryStore store;
  late FakeTransport transport;
  late ParvozCore core;
  late PushController push;

  setUp(() {
    server = FakeServer()
      ..on('POST', '/school/auth/mobile/activate', () => (status: 200, body: FakeServer.grant()))
      ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
      ..on('PUT', '/school/auth/mobile/push-token', () => (status: 204, body: null));
    store = MemoryStore();
    transport = FakeTransport();
    core = fakeCore(server, store: store);
    push = PushController(core: core, transport: transport);
    addTearDown(push.dispose);
  });

  int tokenWrites() => server.count('PUT', '/school/auth/mobile/push-token');

  test("ulanishda token yoziladi; sessiya bo'lmasa — yozilmaydi", () async {
    push.start(signedIn: false);
    await pumpEventQueue();
    expect(tokenWrites(), 0);

    await core.session.activate('ABCD-EFG-HJK');
    await pumpEventQueue();
    expect(tokenWrites(), 1);
  });

  test('ishga tushishda saqlangan sessiya bilan va token almashganda — qayta yoziladi', () async {
    store.value = const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s');
    push.start(signedIn: true);
    await pumpEventQueue();
    expect(tokenWrites(), 1);

    transport
      ..current = 'fcm-2'
      ..refreshes.add('fcm-2');
    await pumpEventQueue();
    expect(tokenWrites(), 2);
  });

  test("tarmoq xatosi ilovani to'xtatmaydi", () async {
    server.on('PUT', '/school/auth/mobile/push-token', () => (status: 503, body: null));
    store.value = const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s');

    await expectLater(push.register(), completes);
  });

  test("oldingi plandagi tozalash xabari: joriy sessiya — tozalanadi; eski sessiyaniki — e'tiborsiz", () async {
    store.value = const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s');
    push.start(signedIn: false);

    transport.messages.add({'type': PushTypes.sessionWipe, 'sessionId': 'old'});
    await pumpEventQueue();
    expect(store.value, isNotNull);

    transport.messages.add({'type': PushTypes.sessionWipe, 'sessionId': 'sid-1'});
    await pumpEventQueue();
    expect(store.value, isNull);
  });

  test("Firebase sozlamasi: dev va prod alohida ilova; iOS — hali yo'q", () {
    final dev = UstozFirebaseOptions.of(AppFlavor.dev, TargetPlatform.android)!;
    final prod = UstozFirebaseOptions.of(AppFlavor.prod, TargetPlatform.android)!;

    expect(dev.appId, isNot(prod.appId));
    expect({dev.projectId, prod.projectId}, {'farzandim-mvp'});
    expect(UstozFirebaseOptions.of(AppFlavor.prod, TargetPlatform.iOS), isNull);
  });
}
