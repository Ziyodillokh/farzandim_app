// Erta ketish (E20), davomat ziddiyatlari (E23·c) va «Sababli» arizalar (E24) testlari uchun: server javoblari va ilova
// ichida manzilga o'tish.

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

const conflictsPath = '/school/attendance/conflicts';

String conflictResolvePath(String id) => '$conflictsPath/$id/resolve';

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

/// Bugungi (2026-12-09) Toshkent soati `HH:MM` — server `at` (UTC, ISO).
String todayAt(String hhmm) {
  final parts = hhmm.split(':').map(int.parse).toList();
  return DateTime.utc(2026, 12, 9, parts[0], parts[1]).subtract(const Duration(hours: 5)).toIso8601String();
}

/// Ochiq ziddiyat (ro'yxat ko'rinishi): [time] — hodisa vaqti, [status] / [inAt] — o'quvchining bugungi yozuvi.
Map<String, Object?> conflictItem(
  String id, {
  required String kind,
  required String time,
  required String name,
  String status = 'PRESENT',
  String? inAt = '07:52',
  String classId = 'c-6b',
  String className = '6-B',
}) => {
  ...conflictJson(id, kind: kind),
  'time': time,
  'at': todayAt(time),
  'studentName': name,
  'classId': classId,
  'className': className,
  'record': {...recordJson('stu-$id', status: status, inAt: inAt), 'classId': classId},
};

/// Hal qilish javobi — `toConflictView` (ism va yozuvsiz).
Map<String, Object?> conflictResolvedJson(String id, {String resolution = 'CONFIRMED'}) =>
    Map.of(conflictJson(id, status: 'RESOLVED'))
      ..['resolution'] = resolution
      ..remove('studentName')
      ..remove('className')
      ..remove('record');

/// Bugungi ochiq ziddiyatlar (soat 08:33, server tartibi — eng eskisi birinchi): k3 08:12 «Sababli», lekin keldi;
/// k2 08:20 chiqib ketdi; k4 08:25 «Kelmadi», lekin keldi (5-A — boshqa sinf); k1 08:31 darsda yo'q (ota-onaga 13 daq).
List<Map<String, Object?>> conflictsBody({Set<String> without = const {}}) => [
  conflictItem('k3', kind: 'EXCUSED_ARRIVAL', time: '08:12', name: 'Karimova Aziza', status: 'EXCUSED', inAt: '08:12'),
  conflictItem('k2', kind: 'STEPPED_OUT', time: '08:20', name: 'Aliyev Ali', inAt: '07:48'),
  conflictItem(
    'k4',
    kind: 'ABSENT_ARRIVAL',
    time: '08:25',
    name: 'Boboyeva Malika',
    status: 'LATE',
    inAt: '08:25',
    classId: 'c-5a',
    className: '5-A',
  ),
  conflictItem('k1', kind: 'NOT_IN_CLASS', time: '08:31', name: 'Yusupov Kamron'),
].where((item) => !without.contains(item['id'])).toList();

/// «Sinflarim» serveri + erta ketish, ziddiyatlar va «Sababli» arizalar ro'yxatlari.
RecordingServer requestsServer() => classesServer()
  ..on('GET', earlyExits, () => (status: 200, body: exitsBody()))
  ..on('GET', conflictsPath, () => (status: 200, body: conflictsBody()))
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
