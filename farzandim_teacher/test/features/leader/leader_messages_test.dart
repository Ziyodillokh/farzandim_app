// Rahbar «Xabarlar»i (D06) va ustoz bildirgan suhbat (D07): haqiqiy ilova soxta server bilan. Bildirilgan suhbatlar —
// faqat direktorga (admin — izoh, so'rov ketmaydi), to'g'ridan-to'g'ri suhbatlar — ustozning suhbat ekrani, e'lonlar —
// «Ota-onalar» va «Xodimlar» bo'limlarida.

import 'package:farzandim_teacher/features/leader/presentation/escalation_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_messages_page.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import '../classes/support.dart' show backButton;
import '../messages/thread_fixtures.dart';
import 'messages_support.dart';
import 'support.dart';

Finder _field(String key) => find.descendant(of: find.byKey(Key(key)), matching: find.byType(EditableText));

Finder _keyPrefix(String prefix) => find.byWidgetPredicate(
  (widget) => widget.key is ValueKey<String> && (widget.key! as ValueKey<String>).value.startsWith(prefix),
);

Map<String, Object?> _query(FakeServer server, String method, String path) {
  final index = server.calls.lastIndexOf('$method $path');
  return index < 0 ? const {} : server.queries[index];
}

Future<RecordingServer> _openMessages(WidgetTester tester, {RecordingServer? server}) async {
  final recording = server ?? leaderMessagesServer();
  await pumpLeaderApp(tester, recording);
  await openTab(tester, 'Xabarlar');
  return recording;
}

Future<void> _openEscalation(WidgetTester tester, String id) async {
  await tester.tap(find.byKey(Key('messages.escalation.$id')));
  await settle(tester);
}

/// Direktor javobi (o'ngda, ismi bilan) qo'shilgan suhbat.
Map<String, Object?> _withDirectorReply(String body, {String status = 'OPEN'}) => escalationDetailJson(
  'x1',
  status: status,
  messages: [
    messageJson('m1', body: 'Diyorga uy ishi juda koʻp.', topic: 'HOMEWORK', createdAt: '2026-12-09T02:41:00.000Z'),
    messageJson(
      'm4',
      author: 'STAFF',
      topic: null,
      body: body,
      byName: 'Karimova Dilnoza',
      createdAt: '2026-12-09T05:10:00.000Z',
    ),
  ],
);

void main() {
  group('D06 «Xabarlar»', () {
    testWidgets("direktor: bildirilgan suhbatlar, to'g'ridan-to'g'ri suhbatlar va ochiqlar soni", (tester) async {
      final server = await _openMessages(tester);

      expect(find.byType(LeaderMessagesPage), findsOneWidget);
      expect(find.byKey(const Key('segment.leadership')), findsOneWidget);
      // E'tibor kutayotganlar: 2 ochiq bildirilgan + 1 o'qilmagan to'g'ridan-to'g'ri — menyu nishoni bilan bir xil.
      expect(find.text('Rahbariyatga\u00A0·\u00A03'), findsOneWidget);
      expect(_query(server, 'GET', escalationsPath), {'status': 'OPEN', 'page': '1'});
      expect(_query(server, 'GET', threadsPath)['status'], 'OPEN');

      final first = find.byKey(const Key('messages.escalation.x1'));
      expect(find.descendant(of: first, matching: find.text('Rahimova Gulnora')), findsOneWidget);
      expect(
        find.descendant(of: first, matching: find.textContaining('Tosheva\u00A0M. yubordi')),
        findsOneWidget,
        reason: "ustoz ismi faqat o'zi bildirgan suhbatda",
      );
      // Oxirgi xabar ustozniki — «Javob: » bilan.
      expect(
        find.descendant(
          of: find.byKey(const Key('messages.escalation.x2')),
          matching: find.text('Javob: Ertaga gaplashamiz'),
        ),
        findsOneWidget,
      );
      // Bildirilganlarda o'qilmaganlar belgisi yo'q (server bermaydi), o'z suhbatida — bor.
      expect(_keyPrefix('messages.unread.x'), findsNothing);
      expect(find.byKey(const Key('messages.direct.d1')), findsOneWidget);
      expect(find.byKey(const Key('messages.unread.d1')), findsOneWidget);
      expect(find.text("TO'G'RIDAN-TO'G'RI\u00A0·\u00A01"), findsOneWidget);
      expect(find.byKey(const Key('messages.directorOnly')), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets("admin: bildirilgan suhbatlar so'ralmaydi — izoh; o'z suhbatlari ko'rinadi", (tester) async {
      final server = await _openMessages(tester, server: leaderMessagesServer(role: 'ADMIN'));

      expect(find.byKey(const Key('messages.directorOnly')), findsOneWidget);
      expect(find.text(escalationsDirectorOnly), findsOneWidget);
      expect(server.count('GET', escalationsPath), 0);
      expect(find.text('Rahbariyatga\u00A0·\u00A01'), findsOneWidget, reason: "faqat o'qilmagan o'z suhbati");
      expect(find.byKey(const Key('messages.direct.d1')), findsOneWidget);
    });

    testWidgets('server 403 bersa — xato emas, izoh', (tester) async {
      final server = leaderMessagesServer()..on('GET', escalationsPath, () => FakeServer.error(403, 'FORBIDDEN'));
      await _openMessages(tester, server: server);

      expect(find.byKey(const Key('messages.directorOnly')), findsOneWidget);
      expect(find.byKey(const Key('messages.escalations.error')), findsNothing);
      expect(find.byKey(const Key('messages.direct.d1')), findsOneWidget);
    });

    testWidgets("yuklab bo'lmasa — xato va «Qayta urinish»", (tester) async {
      var fail = true;
      final server = leaderMessagesServer();
      final ok = escalationPageJson([escalationJson('x1')], open: 1);
      server.on('GET', escalationsPath, () => fail ? FakeServer.error(500, 'INTERNAL') : (status: 200, body: ok));
      await _openMessages(tester, server: server);

      expect(find.byKey(const Key('messages.escalations.error')), findsOneWidget);
      fail = false;
      await tester.tap(
        find.descendant(of: find.byType(LeaderMessagesPage), matching: find.text('Qayta urinish')).first,
      );
      await settle(tester);
      expect(find.byKey(const Key('messages.escalation.x1')), findsOneWidget);
      expect(find.text('Rahbariyatga\u00A0·\u00A02'), findsOneWidget, reason: "1 ochiq bildirilgan + 1 o'qilmagan");
    });

    testWidgets("«Hal qilinganlar»: ikkala ro'yxat RESOLVED bilan, ochiqlar soni yorliqda qoladi", (tester) async {
      final server = leaderMessagesServer();
      server.on('GET', escalationsPath, () {
        final resolved = server.queries.last['status'] == 'RESOLVED';
        return (
          status: 200,
          body: escalationPageJson(resolved ? const [] : [escalationJson('x1'), escalationJson('x2')]),
        );
      });
      await _openMessages(tester, server: server);

      final toggle = find.byKey(const Key('messages.showResolved'));
      await tester.ensureVisible(toggle);
      await tester.tap(toggle);
      await settle(tester);

      expect(_query(server, 'GET', escalationsPath)['status'], 'RESOLVED');
      expect(_query(server, 'GET', threadsPath)['status'], 'RESOLVED');
      expect(find.byKey(const Key('messages.escalations.empty')), findsOneWidget);
      expect(find.text('Rahbariyatga\u00A0·\u00A03'), findsOneWidget);

      await tester.ensureVisible(find.byKey(const Key('messages.showOpen')));
      await tester.tap(find.byKey(const Key('messages.showOpen')));
      await settle(tester);
      expect(find.byKey(const Key('messages.escalation.x1')), findsOneWidget);
    });

    testWidgets("«Ota-onalar» va «Xodimlar»: e'lonlar o'z bo'limida, qamrov bilan", (tester) async {
      final server = await _openMessages(tester);
      expect(server.count('GET', announcementsPath), 0, reason: "e'lonlar bo'lim ochilganda so'raladi");

      await tester.tap(find.byKey(const Key('segment.parents')));
      await settle(tester);
      expect(_query(server, 'GET', announcementsPath), {'page': '1', 'limit': '30'});
      expect(find.byKey(const Key('announcement.a1')), findsOneWidget);
      expect(find.byKey(const Key('announcement.a3')), findsOneWidget);
      expect(find.byKey(const Key('announcement.a2')), findsNothing);
      expect(find.text("612\u00A0/\u00A0648 yetkazildi · 400\u00A0o'qidi"), findsOneWidget);
      final scheduled = find.byKey(const Key('announcement.a3'));
      expect(find.descendant(of: scheduled, matching: find.text('Tanaffusni kutmoqda')), findsOneWidget);
      expect(find.descendant(of: scheduled, matching: find.text('7\u2060-\u2060A, 6\u2060-\u2060B')), findsOneWidget);
      expect(find.descendant(of: scheduled, matching: find.text('58\u00A0oluvchi')), findsOneWidget);
      expect(find.descendant(of: scheduled, matching: find.textContaining('Tanaffusda · ')), findsOneWidget);
      expect(find.text('Karimova\u00A0D.'), findsNWidgets(2));

      await tester.tap(find.byKey(const Key('segment.staff')));
      await settle(tester);
      expect(find.byKey(const Key('announcement.a2')), findsOneWidget);
      expect(find.byKey(const Key('announcement.a1')), findsNothing);
      expect(find.text('Barcha xodimlar'), findsOneWidget);
      expect(find.text('54\u00A0xodim'), findsOneWidget);
      expect(server.count('GET', announcementsPath), 1, reason: "bitta ro'yxat ikkala bo'limga");
    });

    testWidgets("e'lonlar bo'sh va xato holati", (tester) async {
      var fail = false;
      final server = leaderMessagesServer()
        ..on(
          'GET',
          announcementsPath,
          () => fail
              ? FakeServer.error(500, 'INTERNAL')
              : (status: 200, body: announcementPageJson([guardianAnnouncementJson('a1')])),
        );
      await _openMessages(tester, server: server);

      await tester.tap(find.byKey(const Key('segment.staff')));
      await settle(tester);
      expect(find.byKey(const Key('announcements.empty')), findsOneWidget);
      expect(find.byKey(const Key('announcements.new')), findsOneWidget);

      fail = true;
      await tester.drag(find.byType(Scrollable).first, const Offset(0, 400));
      await settle(tester);
      expect(find.byType(SnackBar), findsOneWidget, reason: 'yangilash xatosi — xabar');
    });

    testWidgets("«Yana ko'rsatish» — keyingi sahifa, takror qator ikki marta chiqmaydi", (tester) async {
      final server = leaderMessagesServer();
      server.on('GET', announcementsPath, () {
        final second = server.queries.last['page'] == '2';
        return (
          status: 200,
          body: announcementPageJson(
            second
                ? [guardianAnnouncementJson('a1'), guardianAnnouncementJson('a4', title: 'Ota-onalar majlisi')]
                : [guardianAnnouncementJson('a1')],
            page: second ? 2 : 1,
            totalPages: 2,
          ),
        );
      });
      await _openMessages(tester, server: server);
      await tester.tap(find.byKey(const Key('segment.parents')));
      await settle(tester);

      final more = find.byKey(const Key('announcements.more'));
      await tester.ensureVisible(more);
      await tester.tap(more);
      await settle(tester);

      expect(_query(server, 'GET', announcementsPath)['page'], '2');
      expect(find.byKey(const Key('announcement.a1')), findsOneWidget);
      expect(find.byKey(const Key('announcement.a4')), findsOneWidget);
      expect(find.byKey(const Key('announcements.more')), findsNothing);
    });

    testWidgets("bo'limga qator chiqmagan sahifa — «yuborilmagan» demaydi, keyingisi o'zi yuklanadi", (tester) async {
      final server = leaderMessagesServer();
      server.on('GET', announcementsPath, () {
        final second = server.queries.last['page'] == '2';
        return (
          status: 200,
          body: announcementPageJson(
            second ? [staffAnnouncementJson('a2')] : [guardianAnnouncementJson('a1')],
            page: second ? 2 : 1,
            totalPages: 2,
          ),
        );
      });
      await _openMessages(tester, server: server);

      await tester.tap(find.byKey(const Key('segment.staff')));
      await settle(tester);

      expect(server.count('GET', announcementsPath), 2);
      expect(_query(server, 'GET', announcementsPath)['page'], '2');
      expect(find.byKey(const Key('announcement.a2')), findsOneWidget);
      expect(find.byKey(const Key('announcements.empty')), findsNothing);
      expect(find.byKey(const Key('announcements.more')), findsNothing);
    });

    testWidgets("avtomatik yuklash xatosi — takror so'ralmaydi, «Yana ko'rsatish» qoladi", (tester) async {
      var failSecond = true;
      final server = leaderMessagesServer();
      server.on('GET', announcementsPath, () {
        final second = server.queries.last['page'] == '2';
        if (second && failSecond) return FakeServer.error(500, 'INTERNAL');
        return (
          status: 200,
          body: announcementPageJson(
            second ? [staffAnnouncementJson('a2')] : [guardianAnnouncementJson('a1')],
            page: second ? 2 : 1,
            totalPages: 2,
          ),
        );
      });
      await _openMessages(tester, server: server);

      await tester.tap(find.byKey(const Key('segment.staff')));
      await settle(tester);
      await settle(tester);

      expect(server.count('GET', announcementsPath), 2, reason: "xato sahifa qayta-qayta so'ralmaydi");
      expect(
        find.byKey(const Key('announcements.empty')),
        findsNothing,
        reason: 'keyingi sahifa bor — «yuborilmagan» emas',
      );
      expect(find.byType(SnackBar), findsOneWidget);
      final more = find.byKey(const Key('announcements.more'));
      expect(more, findsOneWidget);

      failSecond = false;
      await tester.ensureVisible(more);
      await tester.tap(more);
      await settle(tester);
      expect(server.count('GET', announcementsPath), 3);
      expect(find.byKey(const Key('announcement.a2')), findsOneWidget);
    });
  });

  group('D07 bildirilgan suhbat', () {
    testWidgets('kim yubordi, kim yozdi: ota-ona, ustoz (chapda) va javob maydoni', (tester) async {
      await _openMessages(tester);
      await _openEscalation(tester, 'x1');

      expect(find.byType(LeaderEscalationPage), findsOneWidget);
      expect(find.textContaining('Tosheva\u00A0M. yubordi · '), findsOneWidget);
      expect(find.textContaining("Javobingiz ota-onaga va ustozga ko'rinadi."), findsOneWidget);
      expect(find.text('Ota-ona'), findsNWidgets(2));
      expect(find.text('Tosheva\u00A0M. · ustoz'), findsOneWidget);
      expect(find.byKey(const Key('thread.message.m2')), findsOneWidget);
      expect(find.byKey(const Key('escalation.resolve')), findsOneWidget);
      expect(find.byKey(const Key('thread.reply')), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets("javob: matn va clientMessageId yuboriladi, rahbariyat javobi o'ngda ismi bilan", (tester) async {
      final server = await _openMessages(tester);
      server.on(
        'POST',
        escalationReplyPath('x1'),
        () => (status: 201, body: _withDirectorReply('Ertaga 10:00 da kuting.')),
      );
      await _openEscalation(tester, 'x1');
      final listLoads = server.count('GET', escalationsPath);

      await tester.enterText(_field('thread.reply'), '  Ertaga 10:00 da kuting. ');
      await tester.tap(find.byKey(const Key('thread.send')));
      await settle(tester);

      final body = server.lastBody('POST', escalationReplyPath('x1'))!;
      expect(body['body'], 'Ertaga 10:00 da kuting.');
      expect(body['clientMessageId'], isA<String>().having((id) => id.length, 'length', greaterThanOrEqualTo(8)));
      expect(find.byKey(const Key('thread.message.m4')), findsOneWidget);
      expect(find.text('Karimova Dilnoza'), findsOneWidget);
      expect(tester.widget<EditableText>(_field('thread.reply')).controller.text, isEmpty);
      expect(_keyPrefix('thread.outgoing.'), findsNothing);

      // Ro'yxat yangilanadi (orqaga qaytganda yangi holat).
      await tester.tap(backButton.first);
      await settle(tester);
      expect(server.count('GET', escalationsPath), greaterThan(listLoads));
    });

    testWidgets("yuborilmagan javob — bosib qayta yuboriladi, o'sha clientMessageId bilan", (tester) async {
      var fail = true;
      final server = await _openMessages(tester);
      server.on(
        'POST',
        escalationReplyPath('x1'),
        () => fail ? FakeServer.error(500, 'INTERNAL') : (status: 201, body: _withDirectorReply('Qabulga keling.')),
      );
      await _openEscalation(tester, 'x1');

      await tester.enterText(_field('thread.reply'), 'Qabulga keling.');
      await tester.tap(find.byKey(const Key('thread.send')));
      await settle(tester);
      final firstId = server.lastBody('POST', escalationReplyPath('x1'))!['clientMessageId'];
      expect(_keyPrefix('thread.retry.'), findsOneWidget);

      fail = false;
      await tester.tap(_keyPrefix('thread.retry.'));
      await settle(tester);
      expect(server.count('POST', escalationReplyPath('x1')), 2);
      expect(server.lastBody('POST', escalationReplyPath('x1'))!['clientMessageId'], firstId);
      expect(_keyPrefix('thread.retry.'), findsNothing);
      expect(find.byKey(const Key('thread.message.m4')), findsOneWidget);
    });

    testWidgets("tezkor javob maydonga qo'yiladi (rahbar matnlari)", (tester) async {
      await _openMessages(tester);
      await _openEscalation(tester, 'x1');

      await tester.tap(find.byKey(const Key('thread.quick.0')));
      await tester.pump();
      expect(tester.widget<EditableText>(_field('thread.reply')).controller.text, leaderQuickReplies.first);
    });

    testWidgets("✓ «Hal qilindi»: holat yangilanadi, tugma yo'qoladi, izoh chiqadi", (tester) async {
      final server = await _openMessages(tester);
      server.on(
        'POST',
        escalationResolvePath('x1'),
        () => (status: 200, body: escalationDetailJson('x1', status: 'RESOLVED')),
      );
      await _openEscalation(tester, 'x1');

      await tester.tap(find.byKey(const Key('escalation.resolve')));
      await settle(tester);

      expect(server.count('POST', escalationResolvePath('x1')), 1);
      expect(find.byKey(const Key('escalation.resolve')), findsNothing);
      expect(find.byKey(const Key('escalation.resolvedNote')), findsOneWidget);
      expect(find.text('Murojaat hal qilindi deb belgilandi'), findsOneWidget);
    });

    testWidgets("«Hal qilindi» xatosi — xabar, holat o'zgarmaydi", (tester) async {
      final server = await _openMessages(tester);
      server.on('POST', escalationResolvePath('x1'), () => FakeServer.error(500, 'INTERNAL'));
      await _openEscalation(tester, 'x1');

      await tester.tap(find.byKey(const Key('escalation.resolve')));
      await settle(tester);

      expect(find.byType(SnackBar), findsOneWidget);
      expect(find.byKey(const Key('escalation.resolve')), findsOneWidget);
      expect(find.byKey(const Key('escalation.resolvedNote')), findsNothing);
    });

    testWidgets("topilmagan suhbat — izoh, «Qayta urinish» yo'q; «Orqaga» — ro'yxatga", (tester) async {
      final server = leaderMessagesServer()..on('GET', escalationPath('x1'), () => FakeServer.error(404, 'NOT_FOUND'));
      await _openMessages(tester, server: server);
      await _openEscalation(tester, 'x1');

      expect(find.byKey(const Key('escalation.error')), findsOneWidget);
      expect(find.textContaining('Suhbat topilmadi'), findsOneWidget);
      expect(find.text('Qayta urinish'), findsNothing);

      await tester.tap(find.byKey(const Key('escalation.back')));
      await settle(tester);
      expect(find.byType(LeaderMessagesPage), findsOneWidget);
    });

    testWidgets("to'g'ridan-to'g'ri suhbat — ustozning suhbat ekrani; «Orqaga» — rahbar «Xabarlar»iga", (tester) async {
      final server = leaderMessagesServer()
        ..on('GET', '$threadsPath/d1', () => (status: 200, body: detailJson('d1', unread: 1)))
        ..on('POST', '$threadsPath/d1/read', () => (status: 200, body: {'readAt': '2026-12-09T05:00:00.000Z'}));
      await _openMessages(tester, server: server);

      await tester.tap(find.byKey(const Key('messages.direct.d1')));
      await settle(tester);
      expect(find.byType(ThreadPage), findsOneWidget);
      expect(find.byKey(const Key('thread.escalate')), findsNothing, reason: "direktor o'ziga bildirmaydi");

      await tester.tap(backButton.first);
      await settle(tester);
      expect(find.byType(LeaderMessagesPage), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });
}
