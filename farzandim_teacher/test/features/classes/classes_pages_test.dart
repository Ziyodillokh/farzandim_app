import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_attendance_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/classes_page.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_choice_store.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import 'support.dart';

/// [key] ostidagi matnli vidjet bormi.
Finder textIn(String key, String text) => find.descendant(of: find.byKey(Key(key)), matching: find.text(text));

void main() {
  late RecordingServer server;

  setUp(() => server = classesServer());

  group('Sinflarim (E16)', () {
    testWidgets('sinf kartalari: halqa, vakolat qatori, kutilayotganlar va erta ketadiganlar', (tester) async {
      await pumpTeacherApp(tester, server);
      await openClasses(tester);

      expect(find.byType(ClassesPage), findsOneWidget);
      // 6-B: 2 / 3 keldi (karta + kechikdi), 1 kutilmoqda, bugun 1 erta ketadi (tasdiqlangan so'rov).
      expect(textIn('classes.card.c-6b', '6-B'), findsOneWidget);
      expect(textIn('classes.card.c-6b', '2'), findsOneWidget);
      expect(textIn('classes.card.c-6b', '/ 3'), findsOneWidget);
      expect(textIn('classes.card.c-6b', '1 kutilmoqda'), findsOneWidget);
      expect(textIn('classes.card.c-6b', '1 erta ketadi'), findsOneWidget);
      expect(
        tester.widget<Text>(find.byKey(const Key('classes.role.c-6b'))).textSpan!.toPlainText(),
        'Sinf rahbari · Matematika',
      );
      // 7-A: faqat fan o'qituvchisi; hamma belgilangan; erta ketish — rahbarlik sinfida emas.
      expect(tester.widget<Text>(find.byKey(const Key('classes.role.c-7a'))).textSpan!.toPlainText(), 'Matematika');
      expect(textIn('classes.card.c-7a', 'Hammasi belgilangan'), findsOneWidget);
      expect(textIn('classes.card.c-7a', '1 erta ketadi'), findsNothing);
      expect(find.text('Halqa — bugun maktabga kelganlar'), findsOneWidget);
      expect(find.byKey(const Key('classes.stale')), findsNothing);
    });

    testWidgets("ochiq 1-dars yo'qlamasi tepada: karta → yo'qlama (E23) va orqaga — Sinflarim", (tester) async {
      server.on('GET', '/school/attendance/roll-calls/current', () => (status: 200, body: boardJson()));
      await pumpTeacherApp(tester, server);
      await openClasses(tester);

      expect(textIn('classes.rollcall.c-6b', "6-B · 1-dars yo'qlamasi"), findsOneWidget);
      expect(textIn('classes.rollcall.c-6b', 'Eshikdan 2 kirmagan'), findsOneWidget);

      await tester.tap(find.byKey(const Key('classes.rollcall.c-6b')));
      await tester.pumpAndSettle();
      expect(find.byType(RollCallPage), findsOneWidget);

      await tester.tap(find.byKey(const Key('rollcall.back')));
      await tester.pumpAndSettle();
      expect(find.byType(RollCallPage), findsNothing);
      expect(find.byType(ClassesPage), findsOneWidget);
    });

    testWidgets("yo'qlama yo'q yoki o'qib bo'lmadi — karta chiqmaydi, sinflar ro'yxati joyida", (tester) async {
      server.on('GET', '/school/attendance/roll-calls/current', () => (status: 200, body: boardJson(items: [])));
      await pumpTeacherApp(tester, server);
      await openClasses(tester);
      expect(find.byKey(const Key('classes.rollcall.c-6b')), findsNothing);
      expect(textIn('classes.card.c-6b', '6-B'), findsOneWidget);
    });

    testWidgets("karta → sinf varag'i (E17) → davomat (E18, menyu ustida) va orqaga", (tester) async {
      await pumpTeacherApp(tester, server);
      await openClasses(tester);

      await tester.tap(find.byKey(const Key('classes.card.c-6b')));
      await tester.pumpAndSettle();
      expect(find.byType(ClassPage), findsOneWidget);
      expect(find.byKey(const Key('shell.tabs')), findsOneWidget, reason: "sinf varag'i tab ichida");
      expect(find.text('Sinf rahbari'), findsOneWidget);
      expect(textIn('class.attendance', '2 / 3 keldi · 1 kutilmoqda'), findsOneWidget);
      expect(find.text("O'QUVCHILAR · 3"), findsOneWidget);
      expect(textIn('class.student.s1', 'Kutilmoqda'), findsOneWidget);
      expect(textIn('class.student.s1', 'Eshikdan kirmagan'), findsOneWidget);
      expect(textIn('class.student.s2', 'Keldi'), findsOneWidget);
      expect(textIn('class.student.s2', 'Kirdi 07:48'), findsOneWidget);
      expect(textIn('class.student.s3', 'Kechikdi'), findsOneWidget);

      await tester.tap(find.byKey(const Key('class.attendance')));
      await tester.pumpAndSettle();
      expect(find.byType(ClassAttendancePage), findsOneWidget);
      expect(find.byKey(const Key('shell.tabs')), findsNothing, reason: "davomat — to'liq ekran");
      expect(find.text('6-B · davomat'), findsOneWidget);

      await tester.tap(backButton);
      await tester.pumpAndSettle();
      expect(find.byType(ClassAttendancePage), findsNothing);
      expect(find.byType(ClassPage), findsOneWidget);

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.byType(ClassPage), findsNothing);
      expect(find.byType(ClassesPage), findsOneWidget);
      // Sinf kuni bitta marta o'qildi: E16, E17 va E18 bir ro'yxatni ko'radi.
      expect(server.count('GET', todayPath('c-6b')), 1);
    });

    testWidgets("sinf yo'q — izoh; server xatosi — «Qayta urinish»", (tester) async {
      var fail = true;
      server.on(
        'GET',
        classesMe,
        () => fail ? FakeServer.error(500, 'INTERNAL') : (status: 200, body: {...meJson(), 'classes': <Object?>[]}),
      );
      // Ilovani avval ishlatgan o'qituvchi (qobiq eslab qolingan) — `/me` xatosi «Sinflarim» ning o'zida ko'rinadi.
      // Eslab qolinmagan bo'lsa, xato kirish ekranida (`shell.start.error`) — leader/shell_choice_test.
      await pumpTeacherApp(tester, server, shells: ShellChoiceStore()..rememberShells('st-1', {AppShell.teacher}));
      await openClasses(tester);
      expect(find.byKey(const Key('classes.error')), findsOneWidget);

      fail = false;
      await tester.tap(find.byKey(const Key('classes.retry')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('classes.error')), findsNothing);
      expect(find.byKey(const Key('classes.empty')), findsOneWidget);
      // Qayta urinish yo'qlamalarni ham qayta so'raydi (ekranni o'zgartirmaydi) — Dio so'rovi 0 ms taymer bilan ketadi.
      await tester.pump(const Duration(milliseconds: 1));
      await tester.pumpAndSettle();
    });

    testWidgets('kun almashgan (ilova kechadan ochiq) — eski halqa haqida ogohlantirish', (tester) async {
      await pumpTeacherApp(tester, server, now: () => DateTime.utc(2026, 12, 10, 3));
      await openClasses(tester);

      expect(find.byKey(const Key('classes.stale')), findsOneWidget);
      expect(find.textContaining('09.12.2026'), findsOneWidget);
    });

    testWidgets("sinf kuni o'qilmasa — karta ochiladi, halqa «—» va belgi", (tester) async {
      server.on('GET', todayPath('c-7a'), () => FakeServer.error(503, 'UNAVAILABLE'));
      await pumpTeacherApp(tester, server);
      await openClasses(tester);

      expect(textIn('classes.card.c-7a', 'Davomat yuklanmadi'), findsOneWidget);
      expect(textIn('classes.card.c-7a', '—'), findsOneWidget);
      expect(textIn('classes.card.c-6b', '1 kutilmoqda'), findsOneWidget);
    });
  });

  test("manzillar: sinf id'si kodlanadi", () {
    expect(AppRoutes.classPage('c-6b'), '/classes/c-6b');
    expect(AppRoutes.classAttendance('c 6/b'), '/classes/c%206%2Fb/attendance');
  });
}
