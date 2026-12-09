import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/app/router.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/application/roll_call_controller.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/classes_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_lock.dart';
import 'support.dart';

const _current = '/school/attendance/roll-calls/current';
const _confirm = '/school/attendance/roll-calls';

void main() {
  late RecordingServer server;
  late FakeTimers timers;
  late DateTime now;

  setUp(() {
    now = testNow;
    timers = FakeTimers();
    server = RecordingServer()..on('GET', _current, () => (status: 200, body: boardJson()));
  });

  /// Telefon o'lchami (360×780) — tor ekranda ham sig'ishi tekshiriladi.
  void phone(WidgetTester tester, {double textScale = 1}) {
    tester.view
      ..physicalSize = const Size(1080, 2340)
      ..devicePixelRatio = 3;
    tester.platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  }

  Future<void> openRollCall(WidgetTester tester, {String classId = 'c-6b', double textScale = 1}) async {
    phone(tester, textScale: textScale);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          parvozCoreProvider.overrideWithValue(signedInCore(server)),
          initialSignedInProvider.overrideWithValue(true),
          attendanceClockProvider.overrideWithValue(() => now),
          attendanceTimerProvider.overrideWithValue(timers.start),
          ...openLockOverrides(),
        ],
        child: const UstozApp(),
      ),
    );
    await tester.pumpAndSettle();
    ProviderScope.containerOf(
      tester.element(find.byType(UstozApp)),
    ).read(routerProvider).go(AppRoutes.rollCall(classId));
    await tester.pumpAndSettle();
    expect(find.byType(RollCallPage), findsOneWidget);
  }

  bool selected(WidgetTester tester, String student, String outcome) =>
      tester
          .widget<GPressable>(
            find.descendant(of: find.byKey(Key('rollcall.mark.$student.$outcome')), matching: find.byType(GPressable)),
          )
          .selected ??
      false;

  String confirmText(WidgetTester tester) => tester.widget<GButton>(find.byKey(const Key('rollcall.confirm'))).label;

  /// Ro'yxat dangasa quriladi — kerakli element ko'ringuncha aylantiriladi (dock'dagi tugmalar — darhol).
  Future<void> tapKey(WidgetTester tester, String key) async {
    final target = find.byKey(Key(key));
    if (target.evaluate().isEmpty) {
      final list = find.descendant(of: find.byType(RollCallPage), matching: find.byType(Scrollable)).first;
      await tester.scrollUntilVisible(target, 200, scrollable: list);
    }
    await tester.ensureVisible(target);
    await tester.pumpAndSettle();
    await tester.tap(target);
    await tester.pumpAndSettle();
  }

  /// 10 soniya o'tdi: taymer ishga tushadi, so'rov tugaydi.
  Future<void> undoWindowElapses(WidgetTester tester) async {
    now = now.add(rollCallUndoDelay);
    timers.fireAll();
    await tester.pump(const Duration(milliseconds: 1));
    await tester.pumpAndSettle();
  }

  testWidgets("eshik ma'lumotidan: kirmaganlar tepada (sukut — «Kelmadi»), «Sababli» qulf, kirganlar bitta qatorda", (
    tester,
  ) async {
    await openRollCall(tester);

    expect(find.text("1-dars yo'qlamasi"), findsOneWidget);
    expect(find.text('17 daq'), findsOneWidget);
    expect(find.text('6-B · 1-dars · 08:30'), findsOneWidget);
    expect(find.text('Eshikdan 1 kirdi · 2 kirmadi'), findsOneWidget);
    expect(find.text('ESHIKDAN KIRMAGANLAR\u00A0·\u00A02'), findsOneWidget);
    expect(find.text("O'quvchi s2"), findsOneWidget);
    expect(find.text('Karta tegilmagan'), findsOneWidget);
    expect(selected(tester, 's2', 'absent'), isTrue);
    expect(selected(tester, 's2', 'inClass'), isFalse);
    // «Sababli» — belgilanmaydi.
    expect(find.text('Sababli'), findsOneWidget);
    expect(find.byKey(const Key('rollcall.mark.s3.inClass')), findsNothing);
    // Kirganlar yig'ma qatorda; ochilsa — «Darsda / Darsda yo'q».
    expect(find.text("1 o'quvchi darsda"), findsOneWidget);
    expect(find.byKey(const Key('rollcall.mark.s1.inClass')), findsNothing);
    expect(find.byKey(const Key('rollcall.shadow')), findsNothing);
    expect(confirmText(tester), 'Tasdiqlash · 1 kelmadi');
  });

  testWidgets("istisnolarni belgilash «Tasdiqlash · N kelmadi» ni yangilaydi; kirgan — «Darsda yo'q»", (tester) async {
    await openRollCall(tester);

    await tapKey(tester, 'rollcall.mark.s2.late');
    expect(selected(tester, 's2', 'late'), isTrue);
    expect(selected(tester, 's2', 'absent'), isFalse);
    expect(confirmText(tester), "Tasdiqlash · kelmagan yo'q");

    await tapKey(tester, 'rollcall.entered.toggle');
    await tapKey(tester, 'rollcall.mark.s1.notInClass');
    expect(find.text("0 o'quvchi darsda"), findsOneWidget);
    expect(find.text("1 nafari «Darsda yo'q» deb belgilandi"), findsOneWidget);

    await tapKey(tester, 'rollcall.mark.s2.absent');
    expect(confirmText(tester), 'Tasdiqlash · 1 kelmadi');
  });

  testWidgets('«Tasdiqlash» — 10 s «Bekor qilish» hisoblagichi; bekor qilinsa hech narsa yuborilmaydi', (tester) async {
    await openRollCall(tester);
    await tapKey(tester, 'rollcall.mark.s2.late');

    await tapKey(tester, 'rollcall.confirm');
    expect(find.text("Yo'qlama yuborilmoqda"), findsOneWidget);
    expect(find.text('1 kechikdi'), findsOneWidget);
    expect(find.text('Davomatga yoziladi'), findsOneWidget);
    expect(find.text('10'), findsOneWidget);

    now = now.add(const Duration(milliseconds: 3500));
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('7'), findsOneWidget);

    await tapKey(tester, 'rollcall.undo');
    expect(find.byKey(const Key('rollcall.editing')), findsOneWidget);
    expect(selected(tester, 's2', 'late'), isTrue, reason: 'belgilar saqlanadi');
    expect(timers.active, isEmpty);

    await undoWindowElapses(tester);
    expect(server.count('POST', _confirm), 0);
  });

  testWidgets("10 s dan keyin faqat istisnolar yuboriladi — «Yo'qlama yuborildi» va natijalar", (tester) async {
    server.on(
      'POST',
      _confirm,
      () => (
        status: 201,
        body: rollCallJson(
          status: 'CONFIRMED',
          students: [
            rollStudentJson('s1'),
            rollStudentJson('s2', entered: false, outcome: 'IN_CLASS'),
            rollStudentJson('s3', entered: false, recordStatus: 'EXCUSED', outcome: 'EXCUSED'),
          ],
        ),
      ),
    );
    await openRollCall(tester);
    await tapKey(tester, 'rollcall.mark.s2.inClass');
    await tapKey(tester, 'rollcall.confirm');
    expect(server.count('POST', _confirm), 0);

    await undoWindowElapses(tester);

    expect(server.lastBody('POST', _confirm), {
      'classId': 'c-6b',
      'marks': [
        {'studentId': 's2', 'mark': 'IN_CLASS'},
      ],
    });
    expect(find.text("Yo'qlama yuborildi"), findsOneWidget);
    expect(find.text('1 karta tegilmagan'), findsOneWidget);
    expect(find.text('Darsda deb belgilandi'), findsOneWidget);
    expect(find.text('1 sababli'), findsOneWidget);
    expect(find.byKey(const Key('rollcall.undo')), findsNothing);

    await tapKey(tester, 'rollcall.close');
    expect(find.byType(RollCallPage), findsNothing);
    expect(find.byType(ClassesPage), findsOneWidget);
  });

  testWidgets('SHADOW — «Sinov rejimi» banneri; natijada ota-onaga xabar ketmaydi', (tester) async {
    server.on('GET', _current, () => (status: 200, body: boardJson(mode: 'SHADOW')));
    await openRollCall(tester);
    expect(find.text('Sinov rejimi — ota-onaga yuborilmaydi.'), findsOneWidget);

    await tapKey(tester, 'rollcall.confirm');

    expect(find.text('Sinov rejimi — ota-onaga yuborilmaydi.'), findsOneWidget);
    expect(find.text('1 kelmadi'), findsOneWidget);
    expect(find.text('Sinov rejimi — xabar yuborilmaydi'), findsOneWidget);
    expect(find.text('Ota-onaga xabar ketadi'), findsNothing);
  });

  testWidgets("eshik ma'lumoti yo'q — hamma «Darsda», izoh bilan", (tester) async {
    server.on(
      'GET',
      _current,
      () => (
        status: 200,
        body: boardJson(
          items: [
            rollCallJson(
              doorData: false,
              students: [
                rollStudentJson('s1', entered: false, outcome: 'IN_CLASS'),
                rollStudentJson('s2', entered: false, outcome: 'IN_CLASS'),
              ],
            ),
          ],
        ),
      ),
    );
    await openRollCall(tester);

    expect(find.byKey(const Key('rollcall.noDoorData')), findsOneWidget);
    expect(find.text("O'QUVCHILAR\u00A0·\u00A02"), findsOneWidget);
    expect(find.text('Karta tegilmagan'), findsNothing);
    expect(selected(tester, 's1', 'inClass'), isTrue);
    expect(confirmText(tester), "Tasdiqlash · kelmagan yo'q");
  });

  group("to'siqlar", () {
    testWidgets("409 ROLLCALL_CLOSED — «Yo'qlama vaqti tugadi»", (tester) async {
      server.on(
        'POST',
        _confirm,
        () => (status: 409, body: {'statusCode': 409, 'code': 'ROLLCALL_CLOSED', 'message': 'closed'}),
      );
      await openRollCall(tester);
      await tapKey(tester, 'rollcall.confirm');

      await undoWindowElapses(tester);

      expect(find.byKey(const Key('rollcall.blocked')), findsOneWidget);
      expect(find.text("Yo'qlama vaqti tugadi"), findsOneWidget);
      expect(find.textContaining("eshik ma'lumotidan yuboriladi"), findsOneWidget);
    });

    testWidgets("AUTO rejim — yo'qlama yoqilmagan", (tester) async {
      server.on('GET', _current, () => (status: 200, body: boardJson(mode: 'AUTO', items: [])));
      await openRollCall(tester);

      expect(find.text("Yo'qlama yoqilmagan"), findsOneWidget);
      expect(find.byKey(const Key('rollcall.confirm')), findsNothing);
    });

    testWidgets("sinf ro'yxatda yo'q — sababi va men oladigan boshqa yo'qlama (o'rinbosar)", (tester) async {
      final other = {...rollCallJson(), 'classId': 'c-7a', 'className': '7-A'};
      server.on('GET', _current, () => (status: 200, body: boardJson(items: [other])));
      await openRollCall(tester);

      expect(find.text("Bu yo'qlama sizda yo'q"), findsOneWidget);
      expect(find.text('7-A · 1-dars'), findsOneWidget);

      await tapKey(tester, 'rollcall.other.c-7a');

      expect(find.text('7-A · 1-dars · 08:30'), findsOneWidget);
      expect(confirmText(tester), 'Tasdiqlash · 1 kelmadi');
    });

    testWidgets("«Yangilash» — oyna ochilgan bo'lsa ro'yxat ko'rinadi", (tester) async {
      server.on('GET', _current, () => (status: 200, body: boardJson(items: [])));
      await openRollCall(tester);
      expect(find.text("Bu yo'qlama sizda yo'q"), findsOneWidget);

      server.on('GET', _current, () => (status: 200, body: boardJson()));
      await tapKey(tester, 'rollcall.reload');
      await tester.pump(const Duration(milliseconds: 1));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('rollcall.editing')), findsOneWidget);
    });
  });

  testWidgets("tarmoq xatosi yuborishda — tahrirga qaytadi, xato ekranning o'zida", (tester) async {
    server.on('POST', _confirm, () => (status: 503, body: {'statusCode': 503, 'code': 'UNAVAILABLE'}));
    await openRollCall(tester);
    await tapKey(tester, 'rollcall.confirm');

    await undoWindowElapses(tester);

    expect(find.byKey(const Key('rollcall.editing')), findsOneWidget);
    expect(find.byKey(const Key('rollcall.failure')), findsOneWidget);
    expect(find.textContaining("Yo'qlama yuborilmadi."), findsOneWidget);

    await tapKey(tester, 'rollcall.mark.s2.late');
    expect(find.byKey(const Key('rollcall.failure')), findsNothing);
  });

  testWidgets("yuklab bo'lmadi — xato va «Qayta urinish»", (tester) async {
    var fail = true;
    server.on(
      'GET',
      _current,
      () => fail ? (status: 500, body: {'statusCode': 500, 'code': 'INTERNAL'}) : (status: 200, body: boardJson()),
    );
    await openRollCall(tester);
    expect(find.byKey(const Key('rollcall.error')), findsOneWidget);

    fail = false;
    await tapKey(tester, 'rollcall.retry');

    expect(find.byKey(const Key('rollcall.editing')), findsOneWidget);
  });

  group('katta shrift (2.0) — hech narsa toshib chiqmaydi, ism buzilmaydi', () {
    const longName = 'Abdurahmonova Mohinurxon Shavkatjonovna';

    setUp(() {
      server.on(
        'GET',
        _current,
        () => (
          status: 200,
          body: boardJson(
            items: [
              rollCallJson(
                students: [
                  {...rollStudentJson('s1'), 'name': longName},
                  {...rollStudentJson('s2', entered: false), 'name': longName},
                  {
                    ...rollStudentJson('s3', entered: false, recordStatus: 'EXCUSED', outcome: 'EXCUSED'),
                    'name': longName,
                  },
                ],
              ),
            ],
          ),
        ),
      );
    });

    testWidgets("ro'yxat (kirganlar ochiq) va natija", (tester) async {
      await openRollCall(tester, textScale: 2);

      final name = tester.widget<Text>(find.text(longName).first);
      expect(name.maxLines, 2);
      expect(name.overflow, TextOverflow.ellipsis);
      // Qisqa sarlavha; «Sababli» ism ostida — ism butun kenglikni oladi, so'z o'rtasidan bo'linmaydi.
      expect(find.text("Yo'qlama"), findsOneWidget);
      final excusedRow = find.byKey(const Key('rollcall.student.s3'));
      final list = find.descendant(of: find.byType(RollCallPage), matching: find.byType(Scrollable)).first;
      await tester.scrollUntilVisible(excusedRow, 200, scrollable: list);
      final excusedName = find.descendant(of: excusedRow, matching: find.text(longName));
      final excusedChip = find.descendant(of: excusedRow, matching: find.text('Sababli'));
      expect(tester.getTopLeft(excusedChip).dy, greaterThanOrEqualTo(tester.getBottomLeft(excusedName).dy));
      await tapKey(tester, 'rollcall.entered.toggle');
      await tapKey(tester, 'rollcall.mark.s1.notInClass');
      await tapKey(tester, 'rollcall.mark.s2.late');
      expect(tester.takeException(), isNull);

      await tapKey(tester, 'rollcall.confirm');
      expect(find.byKey(const Key('rollcall.undo')), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets("to'siq ekrani", (tester) async {
      server.on('GET', _current, () => (status: 200, body: boardJson(mode: 'AUTO', items: [])));
      await openRollCall(tester, textScale: 2);

      expect(find.text("Yo'qlama yoqilmagan"), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });
}
