import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fakes.dart';
import '../support/software_device_key.dart';

void main() {
  late MemorySessionStore store;
  late SoftwareDeviceKey key;
  late ParvozCore core;

  setUp(() async {
    key = SoftwareDeviceKey();
    await key.publicKey();
    store = signedInStore();
    core = buildCore(http: FakeHttp(), store: store, key: key);
  });

  test('joriy sessiyaga tegishli tozalash xabari — qurilma tozalanadi', () async {
    final ended = core.session.events.firstWhere((event) => event is SessionEnded);

    final outcome = await core.push.handle({'type': PushTypes.sessionWipe, 'sessionId': 'sid-1'});

    expect(outcome, isA<PushWiped>());
    expect(store.value, isNull);
    expect(key.deletes, 1);
    expect((await ended as SessionEnded).reason, SessionEndReason.remoteWipe);
  });

  test("eski sessiyaning kech kelgan xabari yangisini o'chirmaydi", () async {
    final outcome = await core.push.handle({'type': PushTypes.sessionWipe, 'sessionId': 'old-session'});

    expect(outcome, isA<PushIgnored>());
    expect(store.value, isNotNull);
    expect(key.deletes, 0);
  });

  test("sessiya yo'q yoki sessionId yo'q — e'tiborsiz", () async {
    expect(await core.push.handle({'type': PushTypes.sessionWipe}), isA<PushIgnored>());
    await store.clear();
    expect(await core.push.handle({'type': PushTypes.sessionWipe, 'sessionId': 'sid-1'}), isA<PushIgnored>());
    expect(key.deletes, 0);
  });

  test("boshqa turlar ilovaga ochish uchun qaytadi; turi yo'q — e'tiborsiz", () async {
    final outcome = await core.push.handle({'type': 'HOMEWORK_SUBMITTED', 'homeworkId': 'hw-1'});

    expect(
      outcome,
      isA<PushOpen>()
          .having((o) => o.type, 'type', 'HOMEWORK_SUBMITTED')
          .having((o) => o.data['homeworkId'], 'id', 'hw-1'),
    );
    expect(await core.push.handle({'title': 'x'}), isA<PushIgnored>());
  });
}
