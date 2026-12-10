// Yangi e'lon (D08) va tasdiq (D09): haqiqiy ilova, PIN / barmoq izi oynasi (`app/step_up_prompt.dart`) va soxta server.
// «Yuborish» → tasdiq varag'i → PIN → `POST /leader/announcements` (`X-Step-Up` imzosi bilan).

import 'package:farzandim_teacher/features/leader/presentation/announce_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_messages_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import 'announce_support.dart';
import 'manage_support.dart' show overviewJson, overviewPath;
import 'messages_support.dart';
import 'support.dart';

void main() {
  testWidgets("butun maktab: tekshiruv, tasdiq varag'i, PIN — imzo bilan yuboriladi, ro'yxat yangilanadi", (
    tester,
  ) async {
    final server = await openCompose(tester);

    // Bo'sh forma — varaq ochilmaydi, maydonlar belgilanadi.
    await tapVisible(tester, 'announce.send');
    expect(find.byKey(const Key('announce.sheet')), findsNothing);
    expect(find.text('Sarlavhani yozing'), findsOneWidget);
    expect(find.text('Matnni yozing'), findsOneWidget);

    await writeAnnouncement(tester);
    expect(find.text('25\u00A0/\u00A01000'), findsOneWidget);
    expect(find.byKey(const Key('announce.students')), findsOneWidget);
    expect(find.textContaining('birinchi tanaffusda yuboriladi'), findsOneWidget);

    await tapVisible(tester, 'announce.send');
    final sheet = find.byKey(const Key('announce.sheet'));
    expect(find.descendant(of: sheet, matching: find.text('Butun maktab')), findsOneWidget);
    expect(find.descendant(of: sheet, matching: find.text('312\u00A0ota-ona')), findsOneWidget);
    expect(find.descendant(of: sheet, matching: find.text('Tanaffusda · 08:45')), findsOneWidget);
    expect(find.descendant(of: sheet, matching: find.text('Qisqartirilgan kun')), findsOneWidget);
    expect(find.byKey(const Key('announce.sheet.urgent')), findsNothing);
    await tester.tap(find.byKey(const Key('announce.confirm')));
    await settle(tester);

    expect(pinPage, findsOneWidget);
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
    final server = leaderMessagesServer()..on('POST', announcementsPath, scheduledReply);
    await pumpLeaderApp(tester, server);
    await openTab(tester, 'Xabarlar');
    await tester.tap(find.byKey(const Key('segment.parents')));
    await settle(tester);
    expect(server.count('GET', announcementsPath), 1);

    await tapVisible(tester, 'announcements.new');
    await writeAnnouncement(tester);
    await sendWithPin(tester);

    expect(server.count('GET', announcementsPath), 2);
    expect(find.byKey(const Key('announcement.a1')), findsOneWidget);
  });

  testWidgets("sinflar: maktab sinflari tartib bilan, kamida bittasi shart, o'quvchilarga ham", (tester) async {
    final server = await openCompose(tester);

    await tapVisible(tester, 'announce.target.classes');
    expect(server.count('GET', overviewPath), greaterThanOrEqualTo(1));
    // Chiplar sinf tartibida (server tartibi — boshqa).
    final order = [
      for (final id in ['c-5a', 'c-6b', 'c-7a', 'c-9b']) tester.getTopLeft(find.byKey(Key('announce.class.$id'))),
    ];
    for (var i = 1; i < order.length; i++) {
      final before = order[i - 1];
      final after = order[i];
      expect(after.dy > before.dy || (after.dy == before.dy && after.dx > before.dx), isTrue, reason: 'tartib: $i');
    }

    await writeAnnouncement(tester);
    await tapVisible(tester, 'announce.send');
    expect(find.byKey(const Key('announce.sheet')), findsNothing);
    expect(find.byKey(const Key('announce.classes.required')), findsOneWidget);

    await tapVisible(tester, 'announce.class.c-7a');
    await tapVisible(tester, 'announce.class.c-5a');
    expect(find.text('SINFLAR\u00A0·\u00A02\u00A0TA'), findsOneWidget);
    await tapVisible(tester, 'announce.students');

    await tapVisible(tester, 'announce.send');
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

  testWidgets("dam olish kuni ham sinflar tanlanadi (bugungi davomat bo'sh bo'lsa ham)", (tester) async {
    final server = leaderMessagesServer()
      ..on('GET', attendancePath, () => (status: 200, body: attendanceJson(classes: const [])));
    await openCompose(tester, server: server);

    await tapVisible(tester, 'announce.target.classes');
    expect(find.byKey(const Key('announce.classes.none')), findsNothing);
    for (final id in ['c-5a', 'c-6b', 'c-7a', 'c-9b']) {
      expect(find.byKey(Key('announce.class.$id')), findsOneWidget, reason: id);
    }
  });

  testWidgets("maktabda sinf yo'q — izoh; sinflar o'qilmasa — xato va «Qayta urinish»", (tester) async {
    final server = leaderMessagesServer()
      ..on('GET', overviewPath, () => (status: 200, body: overviewJson(classes: const [])));
    await openCompose(tester, server: server);

    await tapVisible(tester, 'announce.target.classes');
    expect(find.byKey(const Key('announce.classes.none')), findsOneWidget);

    server.on('GET', overviewPath, () => FakeServer.error(500, 'INTERNAL'));
    await tapVisible(tester, 'announce.target.school');
    await tapVisible(tester, 'announce.target.classes');
    expect(find.byKey(const Key('announce.classes.error')), findsOneWidget);

    server.on('GET', overviewPath, () => (status: 200, body: overviewJson(classes: announceClasses)));
    await tester.ensureVisible(find.text('Qayta urinish'));
    await tester.tap(find.text('Qayta urinish'));
    await settle(tester);
    expect(find.byKey(const Key('announce.class.c-5a')), findsOneWidget);
  });

  testWidgets("varaqda «Bekor qilish» yoki PIN oynasi yopilsa — so'rov ketmaydi, forma qoladi", (tester) async {
    final server = await openCompose(tester);
    await writeAnnouncement(tester);

    await tapVisible(tester, 'announce.send');
    await tester.tap(find.byKey(const Key('announce.cancel')));
    await settle(tester);
    expect(pinPage, findsNothing);

    await tapVisible(tester, 'announce.send');
    await tester.tap(find.byKey(const Key('announce.confirm')));
    await settle(tester);
    await tester.tap(find.byKey(const Key('pinConfirm.close')));
    await settle(tester);

    expect(server.count('POST', announcementsPath), 0);
    expect(find.byType(AnnouncePage), findsOneWidget);
    expect(find.byKey(const Key('announce.error')), findsNothing);
    expect(tester.widget<EditableText>(announceField('announce.title')).controller.text, 'Qisqartirilgan kun');
  });

  testWidgets('«Shoshilinch» (direktor): izoh va varaq ogohlantiradi; server rad etsa — sababi', (tester) async {
    final server = await openCompose(tester);
    server.on('POST', announcementsPath, () => FakeServer.error(403, 'URGENT_DIRECTOR_ONLY'));
    await writeAnnouncement(tester);

    await tapVisible(tester, 'announce.urgent');
    expect(find.text('Shoshilinch — darhol yuboriladi, dars va sokin soatda ham.'), findsOneWidget);
    await tapVisible(tester, 'announce.send');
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
    await openCompose(tester, server: leaderMessagesServer(role: 'ADMIN'));
    expect(find.byKey(const Key('announce.urgent')), findsNothing);
    expect(find.byKey(const Key('announce.target.staff')), findsOneWidget);
  });

  testWidgets("xodimlarga: sinf va o'quvchi maydonlari yo'q; oluvchi topilmasa — tushunarli sabab", (tester) async {
    final server = await openCompose(tester);
    server.on(
      'POST',
      announcementsPath,
      () => (
        status: 400,
        body: {'statusCode': 400, 'code': 'VALIDATION', 'message': 'target: errors.announcements.noRecipients'},
      ),
    );

    await tapVisible(tester, 'announce.target.staff');
    expect(find.byKey(const Key('announce.students')), findsNothing);
    expect(find.byKey(const Key('announce.classes')), findsNothing);
    expect(find.text("Xodimlar lentasida darhol ko'rinadi, push — dars tugagach."), findsOneWidget);
    await writeAnnouncement(tester, title: 'Pedagogik kengash', body: 'Bugun 15:00 da.');
    await sendWithPin(tester);

    expect(server.lastBody('POST', announcementsPath), {
      'target': 'STAFF',
      'title': 'Pedagogik kengash',
      'body': 'Bugun 15:00 da.',
      'urgent': false,
    });
    expect(find.textContaining('oladigan hech kim topilmadi'), findsOneWidget);
  });

  testWidgets("javobni o'qib bo'lmasa ham e'lon yuborilgan — xato emas, forma yopiladi", (tester) async {
    final server = await openCompose(tester);
    server.on('POST', announcementsPath, () => (status: 201, body: <String, Object?>{}));
    await writeAnnouncement(tester);
    await sendWithPin(tester);

    expect(server.count('POST', announcementsPath), 1);
    expect(find.byType(AnnouncePage), findsNothing);
    expect(find.text("E'lon yuborildi."), findsOneWidget);
  });
}
