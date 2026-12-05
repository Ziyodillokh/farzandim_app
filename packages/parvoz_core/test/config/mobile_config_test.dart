import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fakes.dart';

void main() {
  test("platforma va versiya yuboriladi, javob o'qiladi, server soati sinxronlanadi", () async {
    final http = FakeHttp();
    final serverTime = DateTime.now().subtract(const Duration(minutes: 7)).millisecondsSinceEpoch;
    http.on(
      'GET',
      '/school/mobile/config',
      (_) => FakeResponse(200, {
        'platform': 'ANDROID',
        'latest': '1.2.0',
        'minSupported': '1.0.0',
        'updateRequired': false,
        'updateAvailable': true,
        'isForceUpdate': false,
        'releaseNotes': 'Yangi',
        'storeUrl': null,
        'serverTime': serverTime,
      }),
    );
    final core = buildCore(http: http);

    final config = await core.config.fetch();

    final request = http.to('GET', '/school/mobile/config').single;
    expect(request.query, {'platform': 'android', 'version': '1.0.0+5'});
    expect(request.header('Authorization'), isNull);
    expect(config.latest, '1.2.0');
    expect(config.updateRequired, isFalse);
    expect(config.updateAvailable, isTrue);
    expect(config.releaseNotes, 'Yangi');
    expect(config.storeUrl, isNull);
    expect(core.clock.offset.inMinutes, inInclusiveRange(-7, -6));
  });

  test('buzilgan javob — ProtocolFailure (jim null emas)', () async {
    final http = FakeHttp()..on('GET', '/school/mobile/config', (_) => const FakeResponse(200, {'latest': '1.0.0'}));

    await expectLater(buildCore(http: http).config.fetch(), throwsA(isA<ProtocolFailure>()));
  });

  test('server soati: offset bilan hozirgi vaqt', () {
    final local = DateTime.utc(2026, 12, 5, 9);
    final clock = ServerClock(now: () => local)..sync(local.add(const Duration(seconds: 90)).millisecondsSinceEpoch);

    expect(clock.offset, const Duration(seconds: 90));
    expect(clock.nowMs(), local.millisecondsSinceEpoch + 90000);
  });

  test("qurilma nomi: bo'sh joylar qisqaradi, 80 belgidan oshmaydi, bo'sh bo'lmaydi", () {
    AppInfo app(String name, [DevicePlatform platform = DevicePlatform.android]) =>
        AppInfo(platform: platform, version: '1.0.0', deviceName: name);

    expect(app('  Redmi   Note 12 ').safeDeviceName, 'Redmi Note 12');
    expect(app('x' * 100).safeDeviceName, hasLength(80));
    expect(app('   ').safeDeviceName, 'Android');
    expect(app('', DevicePlatform.ios).safeDeviceName, 'iPhone');
  });
}
