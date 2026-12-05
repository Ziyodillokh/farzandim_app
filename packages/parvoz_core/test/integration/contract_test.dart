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

final String? _base = Platform.environment['PARVOZ_CONTRACT_API'];
const _school = 'tekshiruv';
const _teacher = 'Karimova Dilnoza';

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
}
