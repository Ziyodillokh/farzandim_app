// «Maktab» (D03): maktabda hozir (foiz, «618 / 648 o'quvchi»), «Diqqat» server tartibida va sinf nomlari bilan, bo'sh
// holat, dam olish kuni, hech kim belgilanmagan («—») va internet uzilganda oxirgi ma'lumot. «Ustoz kafolati»: bandlarda
// o'qituvchi ismi va vaqt yo'q.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/presentation/attendance_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:farzandim_teacher/features/notifications/presentation/notifications_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import 'support.dart';

Finder _in(String key, Finder matching) => find.descendant(of: find.byKey(Key(key)), matching: matching);

double _top(WidgetTester tester, String key) => tester.getTopLeft(find.byKey(Key(key))).dy;

/// Vaqt («08:34») yoki o'qituvchi faolligi yozilgan matnlar.
final _forbidden = RegExp(r"\d{1,2}:\d{2}|faollik|o'qituvchi", caseSensitive: false);

List<String> _texts(WidgetTester tester, String key) => [
  for (final text in tester.widgetList<Text>(_in(key, find.byType(Text)))) ?text.data,
];

void main() {
  testWidgets('maktabda hozir: foiz, kelganlar va hisoblagichlar', (tester) async {
    await pumpLeaderApp(tester, leaderServer());

    expect(find.byKey(const Key('school.now')), findsOneWidget);
    expect(tester.widget<Text>(find.byKey(const Key('school.now.rate'))).data, '95%');
    expect(tester.widget<Text>(find.byKey(const Key('school.now.came'))).data, "${ofTotal(618, 648)} o'quvchi");
    for (final part in ['600 vaqtida', '18 kechikdi', '21 kelmadi', '9 sababli']) {
      expect(_in('school.now', find.text(part)), findsOneWidget, reason: part);
    }
    // Hammasi belgilangan — «belgilanmagan» va «erta ketdi» hisoblagichlari ko'rsatilmaydi.
    expect(_in('school.now', find.textContaining('belgilanmagan')), findsNothing);
    expect(_in('school.now', find.textContaining('erta ketdi')), findsNothing);
    expect(find.byKey(const Key('school.greeting')), findsOneWidget);
    // Server taqqoslay olmasa (`trend: null`) — belgi yo'q.
    expect(find.byKey(const Key('school.now.trend')), findsNothing);
  });

  testWidgets("«+1,2%» — kechaga nisbatan, yashil; kamaysa «−3,3%» to'q sariq, oldingi o'quv kuniga nisbatan", (
    tester,
  ) async {
    // Karta ekran o'quvchida bitta tugun bo'lib o'qiladi — belgi izohi uning ichida.
    final handle = tester.ensureSemantics();
    final server = leaderServer()
      ..on(
        'GET',
        homePath,
        () => (status: 200, body: homeJson(trend: {'previousDate': '2026-12-08', 'delta': 1.2})),
      );
    await pumpLeaderApp(tester, server);

    final up = tester.widget<GChip>(find.byKey(const Key('school.now.trend')));
    expect((up.label, up.kind, up.icon), ('+1,2%', GChipKind.ok, GIcons.chartLineUp));
    expect(find.bySemanticsLabel(RegExp("Kechaga nisbatan 1,2 foiz ko'p")), findsOneWidget);
    // Belgi «MAKTABDA HOZIR» qatorida, foiz halqasidan tepada.
    expect(
      tester.getTopLeft(find.byKey(const Key('school.now.trend'))).dy <
          tester.getTopLeft(find.byKey(const Key('school.now.rate'))).dy,
      isTrue,
    );

    // Dushanba: oldingi o'quv kuni — shanba.
    server.on(
      'GET',
      homePath,
      () => (status: 200, body: homeJson(trend: {'previousDate': '2026-12-05', 'delta': -3.3})),
    );
    await tester.fling(find.byType(Scrollable).first, const Offset(0, 500), 1500);
    await settle(tester);
    final down = tester.widget<GChip>(find.byKey(const Key('school.now.trend')));
    expect((down.label, down.kind, down.icon), ('−3,3%', GChipKind.warn, null));
    expect(find.bySemanticsLabel(RegExp("Oldingi o'quv kuniga nisbatan 3,3 foiz kam")), findsOneWidget);
    handle.dispose();
  });

  testWidgets("«Diqqat»: server tartibi, sinf nomlari; ism va vaqt yo'q; yo'qlama bandi → Davomat", (tester) async {
    await pumpLeaderApp(tester, leaderServer());

    expect(find.text('DIQQAT · 3'), findsOneWidget);
    final emergency = _top(tester, 'school.attention.emergency');
    final earlyExit = _top(tester, 'school.attention.earlyExitPending');
    final rollcall = _top(tester, 'school.attention.rollcallLate');
    expect(emergency < earlyExit && earlyExit < rollcall, isTrue);

    expect(_in('school.attention.emergency', find.text('Favqulodda rejim yoqilgan')), findsOneWidget);
    expect(_in('school.attention.emergency', find.text('Butun maktab')), findsOneWidget);
    expect(
      _in(
        'school.attention.earlyExitPending',
        find.text("2 ta so'rov javob kutmoqda · ${classLabel('7-A')}, ${classLabel('9-B')}"),
      ),
      findsOneWidget,
    );
    expect(_in('school.attention.rollcallLate', find.text("Yo'qlama kutilmoqda")), findsOneWidget);
    expect(
      _in('school.attention.rollcallLate', find.text('2 ta sinf · ${classLabel('5-A')}, ${classLabel('6-B')}')),
      findsOneWidget,
    );
    for (final key in [
      'school.attention.emergency',
      'school.attention.earlyExitPending',
      'school.attention.rollcallLate',
    ]) {
      for (final text in _texts(tester, key)) {
        expect(_forbidden.hasMatch(text), isFalse, reason: '$key: «$text»');
      }
    }

    await tester.ensureVisible(find.byKey(const Key('school.attention.rollcallLate')));
    await tester.tap(find.byKey(const Key('school.attention.rollcallLate')));
    await settle(tester);
    expect(find.byType(LeaderAttendancePage), findsOneWidget);
  });

  testWidgets("ziddiyat bitta sinfda — to'g'ri o'sha sinfga", (tester) async {
    final server = leaderServer()
      ..on(
        'GET',
        homePath,
        () => (
          status: 200,
          body: homeJson(
            attention: [
              attentionJson('ATTENDANCE_CONFLICT', classIds: ['c-6b']),
            ],
          ),
        ),
      );
    await pumpLeaderApp(tester, server);

    expect(
      _in('school.attention.attendanceConflict', find.text('1 ta hal qilinmagan · ${classLabel('6-B')}')),
      findsOneWidget,
    );
    await tester.tap(find.byKey(const Key('school.attention.attendanceConflict')));
    await settle(tester);
    expect(find.byKey(const Key('class.header')), findsOneWidget);
    expect(server.count('GET', classDayPath('c-6b')), 1);
  });

  test("sinf nomi chiziqcha yonida qatorga bo'linmaydi", () {
    expect(classLabel('7-A'), '7\u2060-\u2060A');
    expect(classLabel('10-V'), '10\u2060-\u2060V');
    expect(classLabel('Tayyorlov'), 'Tayyorlov');
  });

  testWidgets("o'quv kuni, lekin davomat vakolati yo'q — karta o'rnida betaraf izoh", (tester) async {
    final server = leaderServer()
      ..on(
        'GET',
        homePath,
        () => (
          status: 200,
          body: {
            ...homeJson(attention: []),
            'attendance': null,
          },
        ),
      );
    await pumpLeaderApp(tester, server);

    expect(find.byKey(const Key('school.noAttendance')), findsOneWidget);
    expect(find.byKey(const Key('school.now')), findsNothing);
    expect(find.byKey(const Key('school.dayOff')), findsNothing);
    expect(find.byKey(const Key('school.allGood')), findsOneWidget);
  });

  testWidgets("buzilgan «Diqqat» bandi tashlab ketiladi — qolganlari ko'rinadi", (tester) async {
    final server = leaderServer()
      ..on(
        'GET',
        homePath,
        () => (
          status: 200,
          body: homeJson(
            attention: [
              {'kind': 'EARLY_EXIT_PENDING', 'count': 'ikki', 'ids': <String>[], 'classIds': <String>[]},
              attentionJson('ROLLCALL_LATE', classIds: ['c-5a']),
            ],
          ),
        ),
      );
    await pumpLeaderApp(tester, server);

    expect(find.byKey(const Key('school.error')), findsNothing);
    expect(find.text('DIQQAT · 1'), findsOneWidget);
    expect(find.byKey(const Key('school.attention.rollcallLate')), findsOneWidget);
    expect(find.byKey(const Key('school.attention.earlyExitPending')), findsNothing);
  });

  testWidgets("«Diqqat» bo'sh — «Hammasi joyida»", (tester) async {
    final server = leaderServer()..on('GET', homePath, () => (status: 200, body: homeJson(attention: [])));
    await pumpLeaderApp(tester, server);

    expect(find.byKey(const Key('school.allGood')), findsOneWidget);
    expect(find.text('Hammasi joyida'), findsOneWidget);
    expect(find.text('DIQQAT'), findsOneWidget);
  });

  testWidgets("hech kim belgilanmagan — foiz o'rnida «—» va izoh", (tester) async {
    final server = leaderServer()
      ..on(
        'GET',
        homePath,
        () => (status: 200, body: homeJson(rate: null, counts: countsJson(pending: 648))),
      );
    await pumpLeaderApp(tester, server);

    expect(tester.widget<Text>(find.byKey(const Key('school.now.rate'))).data, '—');
    expect(tester.widget<Text>(find.byKey(const Key('school.now.came'))).data, "${ofTotal(0, 648)} o'quvchi");
    expect(find.text('Bugun hali hech kim belgilanmagan.'), findsOneWidget);
  });

  testWidgets("dam olish kuni — davomat kartasi o'rnida izoh", (tester) async {
    final server = leaderServer()
      ..on('GET', homePath, () => (status: 200, body: homeJson(schoolDay: false, attention: [])));
    await pumpLeaderApp(tester, server);

    expect(find.byKey(const Key('school.dayOff')), findsOneWidget);
    expect(find.byKey(const Key('school.now')), findsNothing);
  });

  testWidgets("yangilab bo'lmadi — oxirgi ma'lumot qoladi, vaqti bilan; birinchi yuklash xatosi — «Qayta urinish»", (
    tester,
  ) async {
    final server = leaderServer();
    await pumpLeaderApp(tester, server);
    expect(find.byKey(const Key('school.now')), findsOneWidget);

    server.on('GET', homePath, () => FakeServer.error(503, 'UNAVAILABLE'));
    await tester.fling(find.byType(Scrollable).first, const Offset(0, 500), 1500);
    await settle(tester);
    expect(find.byKey(const Key('school.stale')), findsOneWidget);
    expect(find.byKey(const Key('school.now')), findsOneWidget);

    // Qaytadan ochilganda ma'lumot yo'q — xato va «Qayta urinish».
    await tester.pumpWidget(const SizedBox());
    final failing = leaderServer()..on('GET', homePath, () => FakeServer.error(503, 'UNAVAILABLE'));
    await pumpLeaderApp(tester, failing);
    expect(find.byKey(const Key('school.error')), findsOneWidget);
    expect(find.byKey(const Key('school.now')), findsNothing);

    failing.on('GET', homePath, () => (status: 200, body: homeJson()));
    await tester.tap(find.byKey(const Key('school.retry')));
    await settle(tester);
    expect(find.byKey(const Key('school.now')), findsOneWidget);
    expect(find.byKey(const Key('school.error')), findsNothing);
  });

  testWidgets("qo'ng'iroqcha — bildirishnomalar", (tester) async {
    await pumpLeaderApp(tester, leaderServer());
    await tester.tap(find.byKey(const Key('school.notifications')));
    await settle(tester);
    expect(find.byType(NotificationsPage), findsOneWidget);
  });
}
