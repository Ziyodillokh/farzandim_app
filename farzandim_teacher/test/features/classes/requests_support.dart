// Erta ketish (E20) va «Sababli» arizalar (E24) testlari uchun: server javoblari va ilova ichida manzilga o'tish.

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/router.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import 'support.dart';

const noticesPath = '/school/attendance/absence-notices';

String exitDecisionPath(String id) => '$earlyExits/$id/decision';
String noticeDecisionPath(String id) => '$noticesPath/$id/decision';
String certificatePath(String id) => '$noticesPath/$id/certificate';

/// Panelda hal qilingan / ko'rib chiqilgan (backend `conflict(status)`).
Reply alreadyHandled(String status) => (status: 409, body: {'statusCode': 409, 'code': 'CONFLICT', 'message': status});

/// Bugungi so'rovlar (soat 08:33): e1 — 12:00 (kutilmoqda), e2 — 09:10 (kutilmoqda, shoshilinch), e3 — tasdiqlangan.
List<Map<String, Object?>> exitsBody({bool e1Approved = false}) => [
  if (e1Approved)
    {...earlyExitJson('e1', status: 'APPROVED'), 'decidedByName': 'Rahimov Bobur'}
  else
    earlyExitJson('e1'),
  {...earlyExitJson('e2', time: '09:10'), 'studentName': 'Yusupova Sarvinoz'},
  {...earlyExitJson('e3', status: 'APPROVED', time: '10:30'), 'studentName': 'Aliyev Ali'},
];

/// n1 — bugungi, kutilmoqda (izoh bilan); n2 — 07.12–08.12, tasdiqlangan (izohsiz); n3 — rad etilgan.
List<Map<String, Object?>> noticesBody({String n1Status = 'PENDING'}) => [
  noticeJson('n1', status: n1Status),
  {
    ...noticeJson('n2', status: 'CONFIRMED', fromDate: '2026-12-07', toDate: '2026-12-08'),
    'studentName': 'Boboyeva Malika',
    'note': null,
  },
  {...noticeJson('n3', status: 'REJECTED'), 'studentName': 'Karimov Sardor'},
];

/// «Sinflarim» serveri + erta ketish va «Sababli» arizalar ro'yxatlari.
RecordingServer requestsServer() => classesServer()
  ..on('GET', earlyExits, () => (status: 200, body: exitsBody()))
  ..on('GET', noticesPath, () => (status: 200, body: noticesBody()));

/// Ilova ichida manzilga o'tish (push bosilgani yoki havola kabi).
Future<void> goTo(WidgetTester tester, String location) async {
  ProviderScope.containerOf(tester.element(find.byType(UstozApp))).read(routerProvider).go(location);
  await tester.pumpAndSettle();
  await settleRequests(tester);
}

/// Varaqdagi tugmani bosish: avval ko'rinadigan joyga suriladi (varaq aylanadi; CI shriftlarida tugma ekran ostida qoladi).
Future<void> tapKey(WidgetTester tester, String key) async {
  final finder = find.byKey(Key(key));
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
}
