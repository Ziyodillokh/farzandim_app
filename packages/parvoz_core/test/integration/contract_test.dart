// Kontrakt testi: haqiqiy server (lokal backend, `_test` baza) va haqiqiy P-256 ECDSA bilan — Dart mijozi va server
// imzo, refresh aylanishi, soat farqi va tozalash bo'yicha bir xil tushunishini tasdiqlaydi.
//
// Ishga tushirish: backend (test sozlamalari) + `seed-2fa.ts` («tekshiruv» maktabi), so'ng
//   PARVOZ_CONTRACT_API=http://localhost:3910/api flutter test test/integration
// O'zgaruvchi berilmasa — o'tkazib yuboriladi (oddiy `flutter test` serversiz ishlaydi).

import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fakes.dart';
import '../support/software_device_key.dart';
import '../support/totp.dart';

final String? _base = Platform.environment['PARVOZ_CONTRACT_API'];
const _school = 'tekshiruv';
const _teacher = 'Karimova Dilnoza';
const _directorPassword = 'Tekshiruv-2026';

void main() {
  late Dio director;
  late String teacherId;

  setUpAll(() async {
    if (_base == null) return;
    director = Dio(BaseOptions(baseUrl: _base!));
    final login = await director.post<Map<String, Object?>>(
      '/school/auth/login',
      data: {'school': _school, 'username': 'direktor', 'password': 'Tekshiruv-2026'},
    );
    director.options.headers['Authorization'] = 'Bearer ${login.data!['accessToken']}';
    final staff = await director.get<Map<String, Object?>>('/school/staff', queryParameters: {'pageSize': 100});
    final items = (staff.data!['items']! as List).cast<Map<String, Object?>>();
    teacherId = items.firstWhere((row) => row['fullName'] == _teacher)['id']! as String;
  });

  Future<String> issueCode() async {
    final response = await director.post<Map<String, Object?>>('/school/staff/$teacherId/app-code');
    return response.data!['code']! as String;
  }

  ParvozCore core(MemorySessionStore store, SoftwareDeviceKey key, {Duration skew = Duration.zero}) =>
      ParvozCore.create(
        config: ApiConfig(baseUrl: _base!),
        app: const AppInfo(platform: DevicePlatform.android, version: '1.0.0', deviceName: 'Kontrakt telefon'),
        store: store,
        deviceKey: key,
        now: () => DateTime.now().add(skew),
      );

  test(
    'ulanish → /me → aylanish → soat farqi → push → qurilmalar → «Ilovadan chiqarish» tozalaydi → qayta ulanish → chiqish',
    () async {
      final store = MemorySessionStore();
      final key = SoftwareDeviceKey(seed: DateTime.now().millisecond);
      final phone = core(store, key);

      final config = await phone.config.fetch();
      expect(config.updateRequired, isFalse);
      expect(phone.clock.offset.inSeconds.abs(), lessThan(5));

      final grant = await phone.session.activate(await issueCode());
      expect(grant.me['scope'], 'OWN_CLASS');
      final me = (await phone.api.get('/school/auth/me'))! as Map;
      expect((me['staff']! as Map)['fullName'], _teacher);

      // Ikki marta aylanish: har biri yangi nonce va imzo bilan, saqlangan token almashadi.
      final first = store.value!.refreshToken;
      await phone.session.refresh();
      final second = store.value!.refreshToken;
      await phone.session.refresh();
      expect({first, second, store.value!.refreshToken}, hasLength(3));

      // Telefon soati 10 daqiqa oldinda: server CLOCK_SKEW qaytaradi, mijoz tenglashtirib qayta imzolaydi.
      final skewed = core(store, key, skew: const Duration(minutes: 10));
      await skewed.session.refresh();
      expect(skewed.clock.offset.inMinutes, inInclusiveRange(-11, -9));

      await phone.api.put('/school/auth/mobile/push-token', data: {'token': 'contract-fcm-token', 'language': 'uz'});
      final sessions = ((await phone.api.get('/school/auth/sessions'))! as Map)['items']! as List;
      expect(
        sessions.cast<Map<String, Object?>>().where((s) => s['current'] == true).single['deviceName'],
        'Kontrakt telefon',
      );

      // Rahbar «Ilovadan chiqarish» ni bosadi — keyingi so'rov sessiya tugaganini aniqlaydi va telefonni tozalaydi.
      await director.post<Object?>('/school/staff/$teacherId/mobile-revoke');
      await expectLater(
        phone.api.get('/school/auth/me'),
        throwsA(isA<SessionEndedFailure>().having((f) => f.reason, 'reason', SessionEndReason.revoked)),
      );
      expect(store.value, isNull);
      expect(key.exists, isFalse);

      // Qayta ulanish (yangi kalit), keyin o'zi chiqadi — serverdagi sessiya ham yopiladi.
      final again = core(store, key);
      await again.session.activate(await issueCode());
      final token = await again.session.accessToken();
      await again.session.signOut();
      expect(store.value, isNull);
      final stale = await Dio(BaseOptions(baseUrl: _base!, validateStatus: (_) => true)).get<Object?>(
        '/school/auth/me',
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
      expect(stale.statusCode, 401);
    },
    skip: _base == null ? 'PARVOZ_CONTRACT_API berilmagan' : false,
    timeout: const Timeout(Duration(minutes: 1)),
  );

  test('TOTP yordamchisi — RFC 6238 test vektori (SHA1, 59-soniya)', () {
    expect(totpCode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 59 ~/ 30), '287082');
  });

  test(
    "rahbar (2FA): /me shells=LEADER; favqulodda rejimni o'chirish imzosiz — STEP_UP_REQUIRED, imzo bilan o'tadi; "
    "telefon soati 7 daqiqa orqada — STEP_UP_INVALID + serverTime, bitta qayta urinishda o'tadi",
    () async {
      // Direktorga 2FA (panel) — test oxirida o'chiriladi (seed holati tiklanadi).
      final setup = await director.post<Map<String, Object?>>('/school/auth/2fa/setup');
      final secret = setup.data!['secret']! as String;
      final step = currentTotpStep();
      await director.post<Object?>('/school/auth/2fa/enable', data: {'code': totpCode(secret, step)});
      addTearDown(() => director.post<Object?>('/school/auth/2fa/disable', data: {'password': _directorPassword}));

      // Telefon: zaxira kirish 2FA bilan (keyingi qadam kodi — takror himoyasi) → rahbar sessiyasi.
      final store = MemorySessionStore();
      final key = SoftwareDeviceKey(seed: DateTime.now().millisecond + 11);
      final phone = core(store, key);
      await phone.session.login(
        LoginCredentials(
          school: _school,
          username: 'direktor',
          password: _directorPassword,
          totp: totpCode(secret, step + 1),
        ),
      );
      final me = StaffMe.fromJson(((await phone.api.get('/school/auth/me'))! as Map).cast<String, Object?>());
      expect(me.isLeader, isTrue);
      expect(me.can('schoolMode.emergency'), isTrue);

      // Yoqish — qayta tasdiqsiz yo'l (istisno); o'chirish — qayta tasdiqli.
      Future<void> emergencyOn() =>
          phone.api.post('/school/school-mode/emergency', data: {'scope': 'SCHOOL', 'reason': 'Kontrakt mashqi'});
      await emergencyOn();
      await expectLater(
        phone.api.post('/school/school-mode/emergency/off'),
        throwsA(isA<RequestFailure>().having((f) => f.code, 'code', ApiErrorCode.stepUpRequired)),
      );

      final prompts = <StepUpContext>[];
      phone.api.stepUpPrompt = (context) async {
        prompts.add(context);
        return true;
      };
      final off = (await phone.api.post('/school/school-mode/emergency/off', stepUp: true))! as Map;
      expect(off['active'], isFalse);
      expect(prompts.single, const StepUpContext(method: 'POST', path: '/api/school/school-mode/emergency/off'));

      // Soat farqi: server STEP_UP_INVALID + serverTime qaytaradi, mijoz soatni tuzatib bir marta qayta yuboradi.
      await emergencyOn();
      phone.clock.sync(DateTime.now().millisecondsSinceEpoch - const Duration(minutes: 7).inMilliseconds);
      final again = (await phone.api.post('/school/school-mode/emergency/off', stepUp: true))! as Map;
      expect(again['active'], isFalse);
      expect(phone.clock.offset.inSeconds.abs(), lessThan(60));
      expect(prompts, hasLength(2));

      await phone.session.signOut();
    },
    skip: _base == null ? 'PARVOZ_CONTRACT_API berilmagan' : false,
    timeout: const Timeout(Duration(minutes: 1)),
  );
}
