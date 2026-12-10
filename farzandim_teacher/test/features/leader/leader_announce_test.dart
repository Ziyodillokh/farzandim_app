// Yangi e'lon (D08) va tasdiq (D09): haqiqiy ilova, PIN / barmoq izi oynasi (`app/step_up_prompt.dart`) va soxta server.
// «Yuborish» → tasdiq varag'i → PIN → `POST /leader/announcements` (`X-Step-Up` imzosi bilan).

import 'package:farzandim_teacher/features/leader/presentation/announce_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_messages_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_confirm_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import '../attendance/support.dart';
import 'messages_support.dart';
import 'support.dart';

Finder _field(String key) => find.descendant(of: find.byKey(Key(key)), matching: find.byType(EditableText));

final Finder _pinPage = find.byType(PinConfirmPage, skipOffstage: false);

/// Rejalashtirilgan vasiy e'loni (sukut bo'yicha server shunday qaytaradi).
Reply _scheduled() => (
  status: 201,
  body: guardianAnnouncementJson('a9', status: 'SCHEDULED', scheduledAt: '2026-12-09T10:55'),
);

Future<RecordingServer> _openCompose(WidgetTester tester, {RecordingServer? server}) async {
  final recording = (server ?? leaderMessagesServer())..on('POST', announcementsPath, _scheduled);
  await pumpLeaderApp(tester, recording);
  await openTab(tester, 'Xabarlar');
  await tester.tap(find.byKey(const Key('messages.announce')));
  await settle(tester);
  expect(find.byType(AnnouncePage), findsOneWidget);
  return recording;
}

Future<void> _tapVisible(WidgetTester tester, String key) async {
  final target = find.byKey(Key(key));
  if (target.evaluate().isEmpty) {
    await tester.scrollUntilVisible(target, 200, scrollable: find.byType(Scrollable).first);
  }
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
  await tester.tap(target);
  await settle(tester);
}

Future<void> _write(
  WidgetTester tester, {
  String title = 'Qisqartirilgan kun',
  String body = 'Darslar 12:30 da tugaydi.',
}) async {
  await tester.enterText(_field('announce.title'), title);
  await tester.enterText(_field('announce.body'), body);
  await tester.pump();
}

/// «Yuborish» → varaq → «Tasdiqlash» → PIN.
Future<void> _sendWithPin(WidgetTester tester) async {
  await _tapVisible(tester, 'announce.send');
  expect(find.byKey(const Key('announce.sheet')), findsOneWidget);
  await tester.tap(find.byKey(const Key('announce.confirm')));
  await settle(tester);
  expect(_pinPage, findsOneWidget);
  await enterPin(tester, testPin);
  await settle(tester);
}

void main() {
  testWidgets("butun maktab: tekshiruv, tasdiq varag'i, PIN — imzo bilan yuboriladi, ro'yxat yangilanadi", (
    tester,
  ) async {
    final server = await _openCompose(tester);

    // Bo'sh forma — varaq ochilmaydi, maydonlar belgilanadi.
    await _tapVisible(tester, 'announce.send');
    expect(find.byKey(const Key('announce.sheet')), findsNothing);
    expect(find.text('Sarlavhani yozing'), findsOneWidget);
    expect(find.text('Matnni yozing'), findsOneWidget);

    await _write(tester);
    expect(find.text('25\u00A0/\u00A01000'), findsOneWidget);
    expect(find.byKey(const Key('announce.students')), findsOneWidget);
    expect(find.textContaining('birinchi tanaffusda yuboriladi'), findsOneWidget);

    await _tapVisible(tester, 'announce.send');
    final sheet = find.byKey(const Key('announce.sheet'));
    expect(find.descendant(of: sheet, matching: find.text('Butun maktab')), findsOneWidget);
    expect(
      find.descendant(of: sheet, matching: find.text("Birinchi tanaffusda (dars bo'lmasa — darhol)")),
      findsOneWidget,
    );
    expect(find.descendant(of: sheet, matching: find.text('Qisqartirilgan kun')), findsOneWidget);
    expect(find.byKey(const Key('announce.sheet.urgent')), findsNothing);
    await tester.tap(find.byKey(const Key('announce.confirm')));
    await settle(tester);

    expect(_pinPage, findsOneWidget);
    expect(find.text("E'lonni PIN kod bilan tasdiqlang"), findsOneWidget);
    expect(server.count('POST', announcementsPath), 0, reason: "PINsiz so'rov ketmaydi");
    await enterPin(tester, testPin);
    await settle(tester);

    expect(server.last('POST', announcementsPath)!.headers['X-Step-Up'], isA<String>());
    expect(server.lastBody('POST', announcementsPath), {
      'target': 'SCHOOL',
      'includeStudents': false,
      'title': 'Qisqartirilgan kun',
      'body': 'Darslar 12:30 da tugaydi.',
      'urgent': false,
    });
    expect(find.byType(AnnouncePage), findsNothing);
    expect(find.byType(LeaderMessagesPage), findsOneWidget);
    expect(find.textContaining("E'lon tanaffusda yuboriladi · "), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets("yuborilgach ochiq e'lonlar ro'yxati qayta so'raladi", (tester) async {
    final server = leaderMessagesServer()..on('POST', announcementsPath, _scheduled);
    await pumpLeaderApp(tester, server);
    await openTab(tester, 'Xabarlar');
    await tester.tap(find.byKey(const Key('segment.parents')));
    await settle(tester);
    expect(server.count('GET', announcementsPath), 1);

    await _tapVisible(tester, 'announcements.new');
    await _write(tester);
    await _sendWithPin(tester);

    expect(server.count('GET', announcementsPath), 2);
    expect(find.byKey(const Key('announcement.a1')), findsOneWidget);
  });

  testWidgets("sinflar: bugungi sinflar tartib bilan, kamida bittasi shart, o'quvchilarga ham", (tester) async {
    final server = await _openCompose(tester);

    await _tapVisible(tester, 'announce.target.classes');
    expect(server.count('GET', attendancePath), greaterThanOrEqualTo(1));
    // Chiplar sinf tartibida (server tartibi — foiz bo'yicha).
    final order = [
      for (final id in ['c-5a', 'c-6b', 'c-7a', 'c-9b']) tester.getTopLeft(find.byKey(Key('announce.class.$id'))),
    ];
    for (var i = 1; i < order.length; i++) {
      final before = order[i - 1];
      final after = order[i];
      expect(after.dy > before.dy || (after.dy == before.dy && after.dx > before.dx), isTrue, reason: 'tartib: $i');
    }

    await _write(tester);
    await _tapVisible(tester, 'announce.send');
    expect(find.byKey(const Key('announce.sheet')), findsNothing);
    expect(find.byKey(const Key('announce.classes.required')), findsOneWidget);

    await _tapVisible(tester, 'announce.class.c-7a');
    await _tapVisible(tester, 'announce.class.c-5a');
    expect(find.text('SINFLAR\u00A0·\u00A02\u00A0TA'), findsOneWidget);
    await _tapVisible(tester, 'announce.students');

    await _tapVisible(tester, 'announce.send');
    expect(
      find.descendant(
        of: find.byKey(const Key('announce.sheet.audience')),
        matching: find.text("5\u2060-\u2060A, 7\u2060-\u2060A · o'quvchilarga ham"),
      ),
      findsOneWidget,
    );
    await tester.tap(find.byKey(const Key('announce.confirm')));
    await settle(tester);
    await enterPin(tester, testPin);
    await settle(tester);

    expect(server.lastBody('POST', announcementsPath), {
      'target': 'CLASSES',
      'classIds': ['c-5a', 'c-7a'],
      'includeStudents': true,
      'title': 'Qisqartirilgan kun',
      'body': 'Darslar 12:30 da tugaydi.',
      'urgent': false,
    });
  });

  testWidgets("dam olish kuni sinflar ro'yxati yo'q — izoh", (tester) async {
    final server = leaderMessagesServer()
      ..on('GET', attendancePath, () => (status: 200, body: attendanceJson(classes: const [])));
    await _openCompose(tester, server: server);

    await _tapVisible(tester, 'announce.target.classes');
    expect(find.byKey(const Key('announce.classes.none')), findsOneWidget);
  });

  testWidgets("varaqda «Bekor qilish» yoki PIN oynasi yopilsa — so'rov ketmaydi, forma qoladi", (tester) async {
    final server = await _openCompose(tester);
    await _write(tester);

    await _tapVisible(tester, 'announce.send');
    await tester.tap(find.byKey(const Key('announce.cancel')));
    await settle(tester);
    expect(_pinPage, findsNothing);

    await _tapVisible(tester, 'announce.send');
    await tester.tap(find.byKey(const Key('announce.confirm')));
    await settle(tester);
    await tester.tap(find.byKey(const Key('pinConfirm.close')));
    await settle(tester);

    expect(server.count('POST', announcementsPath), 0);
    expect(find.byType(AnnouncePage), findsOneWidget);
    expect(find.byKey(const Key('announce.error')), findsNothing);
    expect(tester.widget<EditableText>(_field('announce.title')).controller.text, 'Qisqartirilgan kun');
  });

  testWidgets('«Shoshilinch» (direktor): izoh va varaq ogohlantiradi; server rad etsa — sababi', (tester) async {
    final server = await _openCompose(tester);
    server.on('POST', announcementsPath, () => FakeServer.error(403, 'URGENT_DIRECTOR_ONLY'));
    await _write(tester);

    await _tapVisible(tester, 'announce.urgent');
    expect(find.text('Shoshilinch — darhol yuboriladi, dars va sokin soatda ham.'), findsOneWidget);
    await _tapVisible(tester, 'announce.send');
    expect(find.byKey(const Key('announce.sheet.urgent')), findsOneWidget);
    expect(find.text('Darhol — dars va sokin soatda ham'), findsOneWidget);
    await tester.tap(find.byKey(const Key('announce.confirm')));
    await settle(tester);
    await enterPin(tester, testPin);
    await settle(tester);

    expect(server.lastBody('POST', announcementsPath)!['urgent'], isTrue);
    expect(find.byType(AnnouncePage), findsOneWidget);
    expect(find.byKey(const Key('announce.error')), findsOneWidget);
    expect(find.text("Shoshilinch e'lonni faqat direktor yuboradi."), findsOneWidget);
  });

  testWidgets("admin: «Shoshilinch» tanlovi yo'q", (tester) async {
    await _openCompose(tester, server: leaderMessagesServer(role: 'ADMIN'));
    expect(find.byKey(const Key('announce.urgent')), findsNothing);
    expect(find.byKey(const Key('announce.target.staff')), findsOneWidget);
  });

  testWidgets("xodimlarga: sinf va o'quvchi maydonlari yo'q; oluvchi topilmasa — tushunarli sabab", (tester) async {
    final server = await _openCompose(tester);
    server.on(
      'POST',
      announcementsPath,
      () => (
        status: 400,
        body: {'statusCode': 400, 'code': 'VALIDATION', 'message': 'target: errors.announcements.noRecipients'},
      ),
    );

    await _tapVisible(tester, 'announce.target.staff');
    expect(find.byKey(const Key('announce.students')), findsNothing);
    expect(find.byKey(const Key('announce.classes')), findsNothing);
    expect(find.text("Xodimlar lentasida darhol ko'rinadi, push — dars tugagach."), findsOneWidget);
    await _write(tester, title: 'Pedagogik kengash', body: 'Bugun 15:00 da.');
    await _sendWithPin(tester);

    expect(server.lastBody('POST', announcementsPath), {
      'target': 'STAFF',
      'title': 'Pedagogik kengash',
      'body': 'Bugun 15:00 da.',
      'urgent': false,
    });
    expect(find.textContaining('oladigan hech kim topilmadi'), findsOneWidget);
  });

  testWidgets("javobni o'qib bo'lmasa ham e'lon yuborilgan — xato emas, forma yopiladi", (tester) async {
    final server = await _openCompose(tester);
    server.on('POST', announcementsPath, () => (status: 201, body: <String, Object?>{}));
    await _write(tester);
    await _sendWithPin(tester);

    expect(server.count('POST', announcementsPath), 1);
    expect(find.byType(AnnouncePage), findsNothing);
    expect(find.text("E'lon yuborildi."), findsOneWidget);
  });
}
