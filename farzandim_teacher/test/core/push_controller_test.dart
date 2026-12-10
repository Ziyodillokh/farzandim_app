import 'package:farzandim_teacher/core/env/app_env.dart';
import 'package:farzandim_teacher/core/push/firebase_config.dart';
import 'package:farzandim_teacher/core/push/push_controller.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';
import '../support/fake_push.dart';

void main() {
  late FakeServer server;
  late MemoryStore store;
  late FakeTransport transport;
  late ParvozCore core;
  late PushController push;
  late List<PushOpen> opened;
  late List<PushOpen> received;

  setUp(() {
    server = FakeServer()
      ..on('POST', '/school/auth/mobile/activate', () => (status: 200, body: FakeServer.grant()))
      ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
      ..on('PUT', '/school/auth/mobile/push-token', () => (status: 204, body: null));
    store = MemoryStore();
    transport = FakeTransport();
    core = fakeCore(server, store: store);
    opened = [];
    received = [];
    push = PushController(core: core, transport: transport, onOpened: opened.add, onReceived: received.add);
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
    expect(received, isEmpty, reason: 'tozalash xabari ekranlarga berilmaydi');
  });

  test('oldingi planda kelgan xabar ochiq ekranlarga beriladi (son yangilanishi uchun), ochilmaydi', () async {
    push.start(signedIn: false);

    transport.messages
      ..add(const {'type': 'STAFF_PUSH', 'kind': 'PARENT_MESSAGE', 'threadId': 't-1'})
      ..add(const {'kind': 'PARENT_MESSAGE'});
    await pumpEventQueue();

    expect(received.single.data['kind'], 'PARENT_MESSAGE', reason: "turi yo'q xabar e'tiborsiz");
    expect(opened, isEmpty);
  });

  group('bosilgan bildirishnoma', () {
    const rollCall = {'type': 'STAFF_PUSH', 'kind': 'ROLLCALL', 'classId': 'c-6b', 'step': 'START', 'count': '1'};

    test('ilova fonda edi — xabar ochish uchun beriladi', () async {
      push.start(signedIn: false);

      transport.opened.add(rollCall);
      await pumpEventQueue();

      expect(opened.single.type, 'STAFF_PUSH');
      expect(opened.single.data['classId'], 'c-6b');
    });

    test('ilovani yopiq holatdan ochgan bildirishnoma — ishga tushishda bir marta', () async {
      transport.initial = rollCall;

      push.start(signedIn: true);
      await pumpEventQueue();

      expect(opened, hasLength(1));
      expect(opened.single.data['kind'], 'ROLLCALL');
    });

    test("oldingi planda kelgan xabar ekranni ochmaydi; turi yo'q xabar e'tiborsiz", () async {
      push.start(signedIn: false);

      transport.messages.add(rollCall);
      transport.opened.add(const {'kind': 'ROLLCALL'});
      await pumpEventQueue();

      expect(opened, isEmpty);
    });

    test('bosilgan tozalash xabari ham joriy sessiyani tozalaydi, ochilmaydi', () async {
      store.value = const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s');
      push.start(signedIn: false);

      transport.opened.add({'type': PushTypes.sessionWipe, 'sessionId': 'sid-1'});
      await pumpEventQueue();

      expect(store.value, isNull);
      expect(opened, isEmpty);
    });
  });

  test("Firebase sozlamasi: faqat Android, faqat o'z flavor'iniki va to'liq bo'lsa", () {
    const dev = (flavor: 'dev', apiKey: 'key', appId: '1:1:android:dev', senderId: '1', projectId: 'farzandim-mvp');

    final options = UstozFirebaseConfig.resolve(AppFlavor.dev, TargetPlatform.android, values: dev);
    expect(options?.appId, '1:1:android:dev');
    expect(options?.projectId, 'farzandim-mvp');
    expect(UstozFirebaseConfig.resolve(AppFlavor.prod, TargetPlatform.android, values: dev), isNull);
    expect(UstozFirebaseConfig.resolve(AppFlavor.dev, TargetPlatform.iOS, values: dev), isNull);
    expect(
      UstozFirebaseConfig.resolve(
        AppFlavor.dev,
        TargetPlatform.android,
        values: (flavor: 'dev', apiKey: '', appId: 'x', senderId: '1', projectId: 'p'),
      ),
      isNull,
    );
  });

  test("build'da sozlama berilmagan (testlar, CI) — push o'chiq", () {
    expect(UstozFirebaseConfig.current(AppFlavor.prod, TargetPlatform.android), isNull);
  });
}
