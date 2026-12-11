// «Eslatmalar · N faol» (D10): faqat ko'rish — tur, keyingi yuborilish (Toshkent vaqti, takrorlanishi), sarlavha,
// kimga va nechta vasiyga; qo'shish va tahrirlash — Maktab panelida.

import 'package:farzandim_teacher/features/leader/domain/leader_reminder.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/reminders_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import 'manage_support.dart';

const _nb = ' ';
const _dot = '$_nb· ';

Future<void> _openReminders(WidgetTester tester, RecordingServer server) async {
  await openManage(tester, server);
  await tapKey(tester, 'manage.tile.reminders');
  expect(find.byType(RemindersPage), findsOneWidget);
}

LeaderReminder _reminder(Map<String, Object?> json) => LeaderReminder.fromJson(json);

void main() {
  testWidgets("ro'yxat: tur, sarlavha, matn, kimga; qo'shish — panelda", (tester) async {
    final server = manageServer();
    await _openReminders(tester, server);

    final first = find.byKey(const Key('reminders.item.r1'));
    expect(find.descendant(of: first, matching: find.text('Majlis')), findsOneWidget);
    expect(find.descendant(of: first, matching: find.text('Ota-onalar majlisi')), findsOneWidget);
    expect(find.descendant(of: first, matching: find.text('Majlis 18:00 da, faollar zalida')), findsOneWidget);
    expect(find.descendant(of: first, matching: find.text('Butun maktab$_dot${'412'}${_nb}vasiy')), findsOneWidget);
    expect(find.descendant(of: first, matching: find.textContaining('09:00')), findsOneWidget);

    final second = find.byKey(const Key('reminders.item.r2'));
    expect(find.descendant(of: second, matching: find.text('Imtihon')), findsOneWidget);
    expect(
      find.descendant(of: second, matching: find.text('9⁠-⁠A, 9⁠-⁠B$_dot${'54'}${_nb}vasiy')),
      findsOneWidget,
    );
    expect(find.descendant(of: second, matching: find.textContaining('har hafta')), findsOneWidget);

    await scrollTo(tester, find.byKey(const Key('reminders.panelOnly')));
    expect(find.byKey(const Key('reminders.item.r3')), findsOneWidget);
    expect(find.byKey(const Key('reminders.panelOnly')), findsOneWidget);
    expect(server.requests.where((r) => r.method != 'GET' && r.uri.path.contains('reminders')), isEmpty);
  });

  testWidgets("bo'sh — tushunarli yozuv; yuklanmasa — xato va «Qayta urinish»", (tester) async {
    final server = manageServer()..on('GET', remindersPath, () => FakeServer.error(500, 'INTERNAL'));
    await _openReminders(tester, server);
    expect(find.byKey(const Key('reminders.error')), findsOneWidget);

    server.on('GET', remindersPath, () => (status: 200, body: remindersJson(const [])));
    await tapKey(tester, 'reminders.retry');
    expect(find.byKey(const Key('reminders.empty')), findsOneWidget);
  });

  group('matnlar', () {
    // Toshkentda 2026-12-09 10:13.
    final now = DateTime.utc(2026, 12, 9, 5, 13);

    test('keyingi yuborilish: bugun, ertaga, sana; takrorlanishi', () {
      expect(reminderWhenText(_reminder(reminderJson('a', nextAt: '2026-12-09T18:00:00')), now: now), 'Bugun, 18:00');
      expect(
        reminderWhenText(
          _reminder(reminderJson('b', repeat: 'WEEKLY')),
          now: now,
        ),
        'Ertaga, 09:00${_dot}har hafta',
      );
      expect(
        reminderWhenText(
          _reminder(reminderJson('c', nextAt: '2027-01-05T08:30:00', repeat: 'MONTHLY')),
          now: now,
        ),
        '5-yanvar, 08:30${_dot}har oy',
      );
      // Toshkentda yarim tundan keyin «bugun» — UTC bo'yicha hali kecha bo'lsa ham.
      final lateNight = DateTime.utc(2026, 12, 9, 19, 30);
      expect(
        reminderWhenText(_reminder(reminderJson('d', nextAt: '2026-12-10T07:00:00')), now: lateNight),
        'Bugun, 07:00',
      );
    });

    test('kimga: sinflar nomisiz va tanlangan vasiylar', () {
      expect(
        reminderAudienceText(_reminder(reminderJson('a', audienceKind: 'CLASSES', recipients: 0))),
        'Tanlangan sinflar$_dot${'0'}${_nb}vasiy',
      );
      expect(
        reminderAudienceText(_reminder(reminderJson('b', audienceKind: 'GUARDIANS', recipients: 3))),
        'Tanlangan vasiylar$_dot${'3'}${_nb}vasiy',
      );
    });

    test("server javobi: noma'lum tur — e'lon; jami — pagination.total dan", () {
      final reminder = _reminder({
        ...reminderJson('a'),
        'kind': 'SOMETHING_NEW',
        'repeat': 'DAILY',
        'audienceKind': null,
      });
      expect(reminder.kind, ReminderKind.announcement);
      expect(reminder.repeat, ReminderRepeat.none);
      expect(reminder.audience, ReminderAudience.school);
      expect(reminderKindTitle(ReminderKind.scheduleChange), "Jadval o'zgarishi");
      expect(_reminder({...reminderJson('b'), 'kind': 'SCHEDULE_CHANGE'}).kind, ReminderKind.scheduleChange);

      final list = ReminderList.fromJson({
        'items': [reminderJson('a'), 'buzilgan'],
        'pagination': const {'page': 1, 'limit': 100, 'total': 7, 'totalPages': 1},
      });
      expect(list.items, hasLength(1));
      expect(list.total, 7);
      expect(ReminderList.fromJson(const {'items': <Object?>[]}).total, 0);
    });
  });
}
