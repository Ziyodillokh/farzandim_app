// «Sinflarim» vidjet testlari: haqiqiy ilova (router, qobiq) soxta server bilan, telefon o'lchamida; soat — test kuni.

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_choice_store.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_lock.dart';
import '../attendance/support.dart';

const classesMe = '/school/auth/me';
const earlyExits = '/school/attendance/early-exits';
const markPath = '/school/attendance/mark';
const correctionsPath = '/school/attendance/corrections';

String todayPath(String classId) => '/school/attendance/classes/$classId/today';

/// 6-B (rahbar + Matematika): 3 o'quvchi — kutilmoqda, karta bilan keldi, kechikdi. 7-A (faqat Matematika): 2 keldi.
RecordingServer classesServer() => RecordingServer()
  ..on('GET', classesMe, () => (status: 200, body: meJson()))
  ..on('GET', earlyExits, () => (status: 200, body: [earlyExitJson('e1', status: 'APPROVED')]))
  ..on(
    'GET',
    todayPath('c-6b'),
    () => (
      status: 200,
      body: classDayJson([
        rowJson('s1', 'Aliyev Ali'),
        rowJson('s2', 'Boboyeva Malika', record: recordJson('s2')),
        rowJson(
          's3',
          'Karimov Sardor',
          record: recordJson('s3', status: 'LATE', inAt: '08:12'),
        ),
      ]),
    ),
  )
  ..on(
    'GET',
    todayPath('c-7a'),
    () => (
      status: 200,
      body: classDayJson([
        rowJson('t1', 'Davronov Jasur', record: recordJson('t1')),
        rowJson('t2', 'Ergasheva Nilufar', record: recordJson('t2')),
      ]),
    ),
  );

/// 360 × 780 dp telefon. [now] — soat (standart: 2026-12-09 08:33 Toshkent). [shells] — eslab qolingan qobiq (ilovani
/// avval ishlatgan xodim; berilmasa — `/me` javobi kutiladi).
Future<void> pumpTeacherApp(
  WidgetTester tester,
  RecordingServer server, {
  DateTime Function()? now,
  ShellChoiceStore? shells,
}) async {
  tester.view
    ..physicalSize = const Size(1080, 2340)
    ..devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        parvozCoreProvider.overrideWithValue(signedInCore(server)),
        initialSignedInProvider.overrideWithValue(true),
        ...openLockOverrides(),
        attendanceClockProvider.overrideWithValue(now ?? () => testNow),
        if (shells != null) shellChoiceStoreProvider.overrideWithValue(shells),
      ],
      child: const UstozApp(),
    ),
  );
  await tester.pumpAndSettle();
}

/// So'rov ekranni o'zgartirmasa ham javobini kutish (Dio 0 ms taymer bilan yuboradi).
Future<void> settleRequests(WidgetTester tester) async {
  await tester.pump(const Duration(milliseconds: 1));
  await tester.pumpAndSettle();
}

Future<void> openClasses(WidgetTester tester) async {
  await tester.tap(find.text('Sinflarim'));
  await tester.pumpAndSettle();
  await settleRequests(tester);
}

Future<void> openAttendance(WidgetTester tester, {String classId = 'c-6b'}) async {
  await openClasses(tester);
  await tester.tap(find.byKey(Key('classes.card.$classId')));
  await tester.pumpAndSettle();
  await tester.tap(find.byKey(const Key('class.attendance')));
  await tester.pumpAndSettle();
}

/// Ekrandagi «Orqaga» tugmasi.
final Finder backButton = find.byWidgetPredicate((widget) => widget is GIconButton && widget.label == 'Orqaga');
