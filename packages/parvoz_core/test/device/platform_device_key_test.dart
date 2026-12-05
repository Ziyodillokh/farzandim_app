import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel(PlatformDeviceKey.channelName);
  final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  final calls = <MethodCall>[];

  void answer(Object? Function(MethodCall call) handler) {
    messenger.setMockMethodCallHandler(channel, (call) async {
      calls.add(call);
      return handler(call);
    });
  }

  setUp(calls.clear);
  tearDown(() => messenger.setMockMethodCallHandler(channel, null));

  test('kanal shartnomasi: publicKey, sign(message), delete', () async {
    answer(
      (call) => switch (call.method) {
        'publicKey' => 'BASE64KEY',
        'sign' => Uint8List.fromList([0x30, 0x06]),
        _ => null,
      },
    );
    final key = PlatformDeviceKey();

    expect(await key.publicKey(), 'BASE64KEY');
    expect(await key.sign(Uint8List.fromList([1, 2, 3])), [0x30, 0x06]);
    await key.delete();

    expect(calls.map((c) => c.method), ['publicKey', 'sign', 'delete']);
    expect((calls[1].arguments as Map)['message'], [1, 2, 3]);
  });

  test('native xato — kod bilan DeviceKeyException', () async {
    answer((_) => throw PlatformException(code: 'NO_KEY', message: 'Device key does not exist'));

    await expectLater(
      PlatformDeviceKey().sign(Uint8List(1)),
      throwsA(isA<DeviceKeyException>().having((e) => e.code, 'code', 'NO_KEY')),
    );
  });

  test("bo'sh javob yoki plagin yo'q — DeviceKeyException", () async {
    answer((_) => null);
    await expectLater(PlatformDeviceKey().publicKey(), throwsA(isA<DeviceKeyException>()));

    messenger.setMockMethodCallHandler(channel, null);
    await expectLater(
      PlatformDeviceKey().publicKey(),
      throwsA(isA<DeviceKeyException>().having((e) => e.code, 'code', 'UNAVAILABLE')),
    );
  });
}
