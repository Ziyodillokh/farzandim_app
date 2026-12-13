// «O'rinbosarlar» (sinf jadvalining ikkinchi bo'limi): bugundan boshlab tayinlanganlar sana bo'yicha, tayinlash (sana —
// smena kunlari, dars — saqlangan jadvaldan, o'rinbosar — `staff` ro'yxatidan), 409 xabarlari, olib tashlash (tasdiq).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import '../leader/manage_support.dart';
import 'timetable_support.dart';

const _nb = ' ';
const _dot = '$_nb· ';

Future<void> _openSubstitutions(WidgetTester tester, RecordingServer server) async {
  await openClassTimetable(tester, server);
  await tester.tap(find.text("O'rinbosarlar"));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets("ro'yxat sana bo'yicha; tayinlash: dars yo'q kun, 409, keyin muvaffaqiyat", (tester) async {
    var items = [substitutionJson('sub-1')];
    final server = timetableServer()
      ..on('GET', substitutionsPath, () => (status: 200, body: substitutionsJson(items: items)));
    replySequence(server, 'POST', substitutionsPath, [
      () => FakeServer.error(409, 'CONFLICT'),
      () {
        final created = substitutionJson(
          'sub-2',
          date: '2026-12-14',
          periodNo: 2,
          subject: 'english',
          staffId: 'st-phys',
          staffName: 'Karimov Bekzod',
        );
        items = [...items, created];
        return (status: 201, body: created);
      },
    ]);
    await _openSubstitutions(tester, server);

    expect(find.byKey(const Key('subs.date.2026-12-10')), findsOneWidget);
    expect(find.text('ERTAGA${_dot}10⁠-⁠DEKABR'), findsOneWidget, reason: "bo'lim sarlavhasi katta harf bilan");
    expect(find.text('1-dars${_dot}Matematika'), findsOneWidget);
    expect(find.text('Tosheva Malika'), findsOneWidget);

    await tapKey(tester, 'subs.add');
    expect(find.byKey(const Key('subsAdd')), findsOneWidget);
    // Bugun (chorshanba) oldindan tanlangan: jadvaldagi 3 ta dars.
    expect(find.byKey(const Key('subsAdd.period.1')), findsOneWidget);
    expect(find.byKey(const Key('subsAdd.period.3')), findsOneWidget);
    expect(find.byKey(const Key('subsAdd.date.2026-12-13')), findsNothing, reason: 'yakshanba — dars kuni emas');
    await tapKey(tester, 'subsAdd.date.2026-12-10');
    expect(find.byKey(const Key('subsAdd.noLessons')), findsOneWidget, reason: "payshanba — jadvalda dars yo'q");

    await tapKey(tester, 'subsAdd.date.2026-12-09');
    await tapKey(tester, 'subsAdd.period.1');
    await tapKey(tester, 'subsAdd.staff.st-hr');
    await tapKey(tester, 'subsAdd.submit');
    expect(find.text("Bu darsga o'rinbosar allaqachon tayinlangan."), findsOneWidget);
    expect(find.byKey(const Key('subsAdd')), findsOneWidget, reason: 'varaq ochiq qoladi');

    await tapKey(tester, 'subsAdd.date.2026-12-14');
    await tapKey(tester, 'subsAdd.period.2');
    await tapKey(tester, 'subsAdd.staff.st-phys');
    await tapKey(tester, 'subsAdd.submit');

    expect(server.lastBody('POST', substitutionsPath), {
      'classId': 'c-5a',
      'date': '2026-12-14',
      'periodNo': 2,
      'staffId': 'st-phys',
    });
    expect(find.byKey(const Key('subsAdd')), findsNothing);
    expect(find.text("O'rinbosar tayinlandi: Karimov Bekzod"), findsOneWidget);
    expect(find.byKey(const Key('subs.date.2026-12-14')), findsOneWidget);
    expect(find.text('2-dars${_dot}Ingliz tili'), findsOneWidget);
  });

  testWidgets("olib tashlash: tasdiq; o'tgan kun (409) — tarixda qoladi; keyin bo'sh ro'yxat", (tester) async {
    var items = [substitutionJson('sub-1')];
    final server = timetableServer()
      ..on('GET', substitutionsPath, () => (status: 200, body: substitutionsJson(items: items)));
    replySequence(server, 'DELETE', substitutionPath('sub-1'), [
      () => FakeServer.error(409, 'CONFLICT'),
      () {
        items = [];
        return (status: 204, body: null);
      },
    ]);
    await _openSubstitutions(tester, server);

    await tapKey(tester, 'subs.remove.sub-1');
    expect(find.byKey(const Key('subs.remove.sheet')), findsOneWidget);
    await tapKey(tester, 'subs.remove.cancel');
    expect(server.count('DELETE', substitutionPath('sub-1')), 0);

    await tapKey(tester, 'subs.remove.sub-1');
    await tapKey(tester, 'subs.remove.confirm');
    expect(find.text("O'tgan kunning o'rinbosari o'chirilmaydi — tarixda qoladi."), findsOneWidget);
    expect(find.byKey(const Key('subs.item.sub-1')), findsOneWidget);

    await tapKey(tester, 'subs.remove.sub-1');
    await tapKey(tester, 'subs.remove.confirm');
    expect(find.text("O'rinbosar olib tashlandi"), findsOneWidget);
    expect(find.byKey(const Key('subs.empty')), findsOneWidget);
    expect(server.count('DELETE', substitutionPath('sub-1')), 2);
  });

  testWidgets("jadvalda saqlanmagan o'zgarish bo'lsa — o'rinbosarlar bo'limida izoh", (tester) async {
    final server = timetableServer();
    await openClassTimetable(tester, server);
    await tapShown(tester, cellRow(3, 3));
    await tapKey(tester, 'lessonEditor.clear');

    await tester.tap(find.text("O'rinbosarlar"));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('subs.draftNote')), findsOneWidget);
    expect(
      find.byKey(const Key('timetable.saveBar')),
      findsNothing,
      reason: "bu bo'limda dock — «O'rinbosar tayinlash»",
    );
    expect(find.byKey(const Key('subs.add')), findsOneWidget);
  });
}
