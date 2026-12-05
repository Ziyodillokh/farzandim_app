import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel(PlatformBiometricGate.channelName);
  final messenger = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  final calls = <MethodCall>[];
  const text = BiometricPromptText(title: 'Parvoz Ustoz', subtitle: 'Ilovani ochish', cancel: 'PIN kod');

  void answer(Object? Function(MethodCall call) handler) {
    messenger.setMockMethodCallHandler(channel, (call) async {
      calls.add(call);
      return handler(call);
    });
  }

  setUp(calls.clear);
  tearDown(() => messenger.setMockMethodCallHandler(channel, null));

  test('kanal shartnomasi: availability, enable / authenticate (matnlar bilan), disable', () async {
    answer(
      (call) => switch (call.method) {
        'availability' => 'available',
        'enable' || 'authenticate' => 'success',
        _ => null,
      },
    );
    final gate = PlatformBiometricGate();

    expect(await gate.availability(), BiometricAvailability.available);
    expect(await gate.enable(text), BiometricResult.success);
    expect(await gate.authenticate(text), BiometricResult.success);
    await gate.disable();

    expect(calls.map((c) => c.method), ['availability', 'enable', 'authenticate', 'disable']);
    expect(calls[2].arguments, {'title': 'Parvoz Ustoz', 'subtitle': 'Ilovani ochish', 'cancel': 'PIN kod'});
  });

  test('natijalar', () async {
    final gate = PlatformBiometricGate();
    for (final (wire, expected) in [
      ('success', BiometricResult.success),
      ('cancelled', BiometricResult.cancelled),
      ('lockout', BiometricResult.lockout),
      ('invalidated', BiometricResult.invalidated),
      ('unavailable', BiometricResult.unavailable),
      ('nimadir', BiometricResult.unavailable),
    ]) {
      answer((_) => wire);
      expect(await gate.authenticate(text), expected, reason: wire);
    }
    for (final (wire, expected) in [
      ('notEnrolled', BiometricAvailability.notEnrolled),
      ('unsupported', BiometricAvailability.unsupported),
      (null, BiometricAvailability.unsupported),
    ]) {
      answer((_) => wire);
      expect(await gate.availability(), expected, reason: '$wire');
    }
  });

  test("native xato yoki plagin yo'q — biometriya ishlatilmaydi (PIN qoladi)", () async {
    answer((_) => throw PlatformException(code: 'KEYSTORE_ERROR'));
    final gate = PlatformBiometricGate();
    expect(await gate.availability(), BiometricAvailability.unsupported);
    expect(await gate.authenticate(text), BiometricResult.unavailable);
    await expectLater(gate.disable(), throwsA(isA<PlatformException>()));

    messenger.setMockMethodCallHandler(channel, null);
    expect(await gate.availability(), BiometricAvailability.unsupported);
    expect(await gate.enable(text), BiometricResult.unavailable);
    await gate.disable();
  });
}
