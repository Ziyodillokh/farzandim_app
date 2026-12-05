// Uchidan-uchiga: haqiqiy `bootstrap` (xavfsiz ombor, qurilmaning haqiqiy kaliti), lokal backend va UI. Direktor kod
// beradi → ilova ulanadi → PIN o'rnatiladi (haqiqiy xesh, isolate'da) → bosh sahifada ism → «Profil»: «Qurilmalarim» da
// shu telefon → «Ilovadan chiqish» serverdagi sessiyani ham yopadi.
//
//   flutter test integration_test -d <qurilma> --flavor dev \
//     --dart-define=API_BASE_URL=http://localhost:3910/api
// Server: backend test sozlamalari + `seed-2fa.ts` («tekshiruv» maktabi). API_BASE_URL berilmasa — o'tkaziladi.

import 'dart:ui';

import 'package:dio/dio.dart';
import 'package:farzandim_teacher/app/bootstrap.dart';
import 'package:farzandim_teacher/core/env/app_env.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

const _api = String.fromEnvironment('API_BASE_URL');
const _teacher = 'Karimova Dilnoza';
const _pin = '802461';

/// Direktor sifatida kirib, o'qituvchiga ulanish kodi oladi.
Future<String> _issueCode() async {
  final director = Dio()..options.baseUrl = _api;
  final login = await director.post<Map<String, Object?>>(
    '/school/auth/login',
    data: {'school': 'tekshiruv', 'username': 'direktor', 'password': 'Tekshiruv-2026'},
  );
  director.options.headers['Authorization'] = 'Bearer ${login.data!['accessToken']}';
  final staff = await director.get<Map<String, Object?>>('/school/staff', queryParameters: {'pageSize': 100});
  final items = (staff.data!['items']! as List).cast<Map<String, Object?>>();
  final id = items.firstWhere((row) => row['fullName'] == _teacher)['id']! as String;
  final code = await director.post<Map<String, Object?>>('/school/staff/$id/app-code');
  return code.data!['code']! as String;
}

/// Qulf klaviaturasi: oltinchi raqamdan keyin xesh hisoblanadi (haqiqiy vaqt).
Future<void> _enterPin(WidgetTester tester, String pin) async {
  for (final digit in pin.split('')) {
    await tester.tap(find.byKey(Key('pin.$digit')));
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> _pumpUntil(WidgetTester tester, Finder finder, {Duration timeout = const Duration(seconds: 20)}) async {
  final deadline = DateTime.now().add(timeout);
  while (finder.evaluate().isEmpty) {
    if (DateTime.now().isAfter(deadline)) throw TestFailure('Kutilgan vidjet chiqmadi: $finder');
    await tester.pump(const Duration(milliseconds: 200));
  }
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    "ishga tushish → kod bilan ulanish → PIN o'rnatish → bosh sahifa → profil → chiqish",
    (tester) async {
      final code = await _issueCode();
      // bootstrap() ilovaning xato ishlovchilarini o'rnatadi — test freymvorkinikini qaytaramiz, aks holda yiqilgan
      // test xatoni ko'rsatmay osilib qoladi.
      final testOnError = FlutterError.onError;
      final testPlatformOnError = PlatformDispatcher.instance.onError;
      await bootstrap(AppEnv.dev());
      FlutterError.onError = testOnError;
      PlatformDispatcher.instance.onError = testPlatformOnError;
      await _pumpUntil(tester, find.byKey(const Key('connect.code')));

      // Klaviaturadagi «Tayyor» — foydalanuvchining haqiqiy yo'li; klaviatura chiqayotganda tugma koordinatasi siljiydi.
      await tester.enterText(find.byKey(const Key('connect.code')), code);
      await tester.testTextInput.receiveAction(TextInputAction.done);

      await _pumpUntil(tester, find.byKey(const Key('pin.1')));
      await _enterPin(tester, _pin);
      await _pumpUntil(tester, find.text('PIN kodni takrorlang'));
      await _enterPin(tester, _pin);
      // Simulyatorda Face ID yozilgan bo'lsa — biometriya taklifi; e2e PIN bilan davom etadi («Keyinroq»).
      const skipOffer = Key('biometricOffer.skip');
      await _pumpUntil(
        tester,
        find.byWidgetPredicate((widget) => widget.key == skipOffer || (widget is Text && widget.data == _teacher)),
      );
      if (find.byKey(skipOffer).evaluate().isNotEmpty) {
        await tester.tap(find.byKey(skipOffer));
        await _pumpUntil(tester, find.text(_teacher));
      }

      // Klaviatura yopilib, sahifa joylashuvi tinchigach bosiladi.
      await tester.pump(const Duration(seconds: 1));
      await tester.tap(find.byKey(const Key('home.profile')));
      await _pumpUntil(tester, find.text('Shu telefon'));

      await tester.tap(find.byKey(const Key('profile.signOut')));
      await _pumpUntil(tester, find.byKey(const Key('connect.code')));
    },
    skip: _api.isEmpty,
  );
}
