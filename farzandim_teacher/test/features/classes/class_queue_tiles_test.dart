// Sinf varag'idagi (E17) «Erta ketish» va «Sababli arizalar» kartalari: sonlar, «Hozir» belgisi, huquq bo'yicha
// ko'rinishi va E20 / E24 ga o'tish («Orqaga» — shu sinf varag'i).

import 'package:farzandim_teacher/features/classes/presentation/absence_notices_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/early_exits_page.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../attendance/support.dart';
import 'requests_support.dart';
import 'support.dart';

Finder _inTile(String tile, String text) => find.descendant(of: find.byKey(Key(tile)), matching: find.text(text));

void main() {
  late RecordingServer server;

  setUp(() => server = requestsServer());

  Future<void> openClass(WidgetTester tester, String classId) async {
    await pumpTeacherApp(tester, server);
    await openClasses(tester);
    await tester.tap(find.byKey(Key('classes.card.$classId')));
    await tester.pumpAndSettle();
    await settleRequests(tester);
    expect(find.byType(ClassPage), findsOneWidget);
  }

  testWidgets('sinf rahbari: «Erta ketish» — kutilayotganlar soni va «Hozir», «Sababli arizalar» — soni', (
    tester,
  ) async {
    await openClass(tester, 'c-6b');

    expect(_inTile('class.exits', 'Erta ketish'), findsOneWidget);
    expect(_inTile('class.exits', "2 so'rov"), findsOneWidget);
    expect(_inTile('class.exits', 'Hozir'), findsOneWidget);
    expect(_inTile('class.notices', 'Sababli arizalar'), findsOneWidget);
    expect(_inTile('class.notices', '1 kutilmoqda'), findsOneWidget);
  });

  testWidgets("kutilayotgan so'rov yo'q — «Hozir» yo'q", (tester) async {
    server
      ..on('GET', earlyExits, () => (status: 200, body: [earlyExitJson('e3', status: 'APPROVED')]))
      ..on('GET', noticesPath, () => (status: 200, body: noticesBody(n1Status: 'CONFIRMED')));
    await openClass(tester, 'c-6b');

    expect(_inTile('class.exits', "So'rov yo'q"), findsOneWidget);
    expect(_inTile('class.exits', 'Hozir'), findsNothing);
    expect(_inTile('class.notices', "Yangi ariza yo'q"), findsOneWidget);
  });

  testWidgets("kartalar E20 / E24 ni ochadi; «Orqaga» — sinf varag'iga qaytadi", (tester) async {
    await openClass(tester, 'c-6b');

    await tester.tap(find.byKey(const Key('class.exits')));
    await tester.pumpAndSettle();
    await settleRequests(tester);
    expect(find.byType(EarlyExitsPage), findsOneWidget);
    await tester.tap(backButton);
    await tester.pumpAndSettle();
    expect(find.byType(ClassPage), findsOneWidget);

    await tester.tap(find.byKey(const Key('class.notices')));
    await tester.pumpAndSettle();
    await settleRequests(tester);
    expect(find.byType(AbsenceNoticesPage), findsOneWidget);
    await tester.tap(backButton);
    await tester.pumpAndSettle();
    expect(find.byType(ClassPage), findsOneWidget);
  });

  testWidgets("fan o'qituvchisi (rahbar emas) — kartalar yo'q", (tester) async {
    await openClass(tester, 'c-7a');

    expect(find.byKey(const Key('class.exits')), findsNothing);
    expect(find.byKey(const Key('class.notices')), findsNothing);
  });

  testWidgets("erta ketish huquqi yo'q — faqat «Sababli arizalar»", (tester) async {
    server.on(
      'GET',
      classesMe,
      () => (
        status: 200,
        body: {
          ...meJson(),
          'permissions': ['attendance.view', 'attendance.mark', 'attendance.correct'],
        },
      ),
    );
    await openClass(tester, 'c-6b');

    expect(find.byKey(const Key('class.exits')), findsNothing);
    expect(find.byKey(const Key('class.notices')), findsOneWidget);
  });
}
