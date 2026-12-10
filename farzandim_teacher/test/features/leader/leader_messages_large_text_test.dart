// Katta shrift (egasi qoidasi): 1×, 1.6× va 2× da rahbar «Xabarlar»i — uchala bo'lim, bildirilgan suhbat, yangi e'lon
// va tasdiq varag'i (qamrov sonlari bilan), menyu nishoni — toshib ketish yo'q, uzun ismlar so'z o'rtasidan uzilmaydi,
// qisqa yorliqlar kesilmaydi.

import 'package:farzandim_teacher/features/leader/presentation/announce_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/escalation_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_messages_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/readable_text.dart';
import '../attendance/support.dart';
import '../messages/thread_fixtures.dart';
import 'messages_support.dart';
import 'support.dart';

const _guardian = "Nurmuhammedova Zulfiyaxon Abdug'aniyevna";
const _student = 'Abdurahmonova Mohinur Baxtiyor qizi';
const _teacher = 'Xudoyberdiyeva Gulchehraxon Ismoilovna';
const _director = 'Abdurahmonova Muxlisaxon Baxtiyor qizi';
const _longText =
    "Assalomu alaykum, farzandimning uy vazifasi bo'yicha muammo bor — har kuni kechgacha o'tiradi, iltimos, "
    'shu masalani direktor bilan muhokama qilsak.';

Map<String, Object?> _longEscalation(String id) => escalationJson(
  id,
  guardian: _guardian,
  student: _student,
  className: '11-B',
  teacher: _teacher,
  preview: {'author': 'PARENT', 'text': _longText, 'at': '2026-12-09T04:40:00.000Z', 'topic': 'HOMEWORK'},
);

RecordingServer _longNamesServer() => leaderMessagesServer()
  ..on('GET', mePath, () => (status: 200, body: leaderMe(['LEADER'], name: _director)))
  ..on('GET', threadSummaryPath, () => (status: 200, body: {'unread': 214, 'open': 214}))
  ..on(
    'GET',
    announcementReachPath,
    () => (
      status: 200,
      body: guardianReachJson(
        target: 'CLASSES',
        guardians: 1648,
        linked: 1612,
        sms: 1036,
        students: 1540,
        includeStudents: true,
      ),
    ),
  )
  ..on(
    'GET',
    escalationsPath,
    () => (status: 200, body: escalationPageJson([_longEscalation('x1'), _longEscalation('x2')], open: 128)),
  )
  ..on(
    'GET',
    escalationPath('x1'),
    () => (
      status: 200,
      body: {
        ...escalationDetailJson(
          'x1',
          teacher: _teacher,
          guardian: _guardian,
          messages: [
            messageJson('m1', body: _longText, topic: 'HOMEWORK', createdAt: '2026-12-09T02:41:00.000Z'),
            messageJson('m2', author: 'STAFF', topic: null, body: _longText, createdAt: '2026-12-09T03:02:00.000Z'),
            messageJson(
              'm3',
              author: 'STAFF',
              topic: null,
              body: 'Qabulga taklif qilamiz.',
              byName: _director,
              createdAt: '2026-12-09T04:02:00.000Z',
            ),
          ],
        ),
        'student': {'id': 's-x1', 'name': _student, 'className': '11-B'},
      },
    ),
  )
  ..on(
    'GET',
    threadsPath,
    () => (
      status: 200,
      body: pageJson([
        {
          ...threadJson('d1', unread: 12),
          'guardian': {'id': 'g-d1', 'fullName': _guardian, 'relation': 'MOTHER'},
          'student': {'id': 's-d1', 'name': _student, 'className': '11-B'},
          'preview': {'author': 'STAFF', 'text': _longText, 'at': '2026-12-09T03:05:00.000Z', 'topic': 'OTHER'},
        },
      ], open: 214),
    ),
  )
  ..on(
    'GET',
    announcementsPath,
    () => (
      status: 200,
      body: announcementPageJson([
        guardianAnnouncementJson(
          'a1',
          title: "Ota-onalar majlisi: yarim yillik natijalar va qishki ta'til rejasi haqida",
          body: _longText,
          urgent: true,
          authorName: _director,
          includeStudents: true,
          stats: {'recipients': 1648, 'delivered': 1612, 'read': 1400},
        ),
        guardianAnnouncementJson(
          'a3',
          target: 'CLASSES',
          status: 'SCHEDULED',
          scheduledAt: '2026-12-09T10:55',
          audienceNames: ['5-A', '5-B', '6-A', '7-A', '8-B', '9-V', '10-A', '11-B'],
          includeStudents: true,
          authorName: _director,
          stats: {'recipients': 258, 'delivered': 0, 'read': 0},
        ),
        staffAnnouncementJson('a2', title: _longText, body: _longText, urgent: true, authorName: _director),
      ]),
    ),
  );

/// [page] sahifasining bosh (vertikal) ro'yxati — maydonlar, gorizontal tezkor javoblar va ostidagi sahifa emas.
Finder _scrollOf(Type page) => find
    .descendant(
      of: find.byType(page),
      matching: find.byWidgetPredicate((w) => w is Scrollable && w.axisDirection == AxisDirection.down),
    )
    .first;

/// Ro'yxat dasturiy aylantiriladi: katta shriftda javob maydoni ekran o'rtasini egallaydi (sudrash unga tushadi).
Future<void> _scrollTo(WidgetTester tester, Type page, double Function(ScrollPosition position) offset) async {
  final position = tester.state<ScrollableState>(_scrollOf(page)).position;
  position.jumpTo(offset(position).clamp(position.minScrollExtent, position.maxScrollExtent));
  await tester.pumpAndSettle();
}

/// Ekran bo'ylab yuqoridan pastga aylantirib, har qadamda matnlarni tekshiradi (ro'yxat faqat ko'ringan qismini
/// chizadi; suhbat oxiridan ochiladi). Tepada tugaydi.
Future<void> _checkWholeScreen(WidgetTester tester, Type page) async {
  await _scrollTo(tester, page, (_) => 0);
  _expectReadable(tester);
  for (var step = 0; step < 12; step++) {
    await _scrollTo(tester, page, (position) => position.pixels + 300);
    _expectReadable(tester);
  }
  await _scrollTo(tester, page, (_) => 0);
}

/// Matn necha qatorga tushgan (o'sha kenglik va shrift bilan qayta joylab).
int _lineCount(WidgetTester tester, Finder text) {
  final paragraph = tester.renderObject<RenderParagraph>(find.descendant(of: text, matching: find.byType(RichText)));
  final painter = TextPainter(
    text: paragraph.text,
    textDirection: paragraph.textDirection,
    textScaler: paragraph.textScaler,
    maxLines: paragraph.maxLines,
  )..layout(maxWidth: paragraph.size.width);
  final lines = painter.computeLineMetrics().length;
  painter.dispose();
  return lines;
}

void _expectReadable(WidgetTester tester) {
  expectNoMidWordBreaks(tester);
  expectNoClippedText(tester);
}

/// [key] ni ko'rinadigan qiladi (ro'yxat faqat ko'ringan qismini quradi).
Future<Finder> _reveal(WidgetTester tester, Type page, String key) async {
  final target = find.byKey(Key(key));
  if (target.evaluate().isEmpty) await _scrollTo(tester, page, (_) => 0);
  if (target.evaluate().isEmpty) await tester.scrollUntilVisible(target, 200, scrollable: _scrollOf(page));
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
  return target;
}

/// [page] dagi [key] ni ko'rinadigan qilib bosadi.
Future<void> _tap(WidgetTester tester, Type page, String key) async {
  await tester.tap(await _reveal(tester, page, key));
  await settle(tester);
}

/// Yangi e'lon maydoniga yozadi.
Future<void> _enter(WidgetTester tester, String key, String text) async {
  final field = await _reveal(tester, AnnouncePage, key);
  await tester.enterText(find.descendant(of: field, matching: find.byType(EditableText)), text);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(loadAppFonts);

  for (final scale in [1.0, 1.6, 2.0]) {
    testWidgets('$scale× shrift: D06, D07, D08, D09 toshmaydi, ismlar butun', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pumpLeaderApp(tester, _longNamesServer());
      await openTab(tester, 'Xabarlar');

      // D06 «Rahbariyatga».
      expect(find.byKey(const Key('messages.escalation.x1')), findsOneWidget);
      await _checkWholeScreen(tester, LeaderMessagesPage);

      // D06 lupa: maydon va «Kamida 2 ta harf» izohi; yopilgach — oddiy ro'yxat.
      await _tap(tester, LeaderMessagesPage, 'messages.search');
      expect(find.byKey(const Key('messages.searchHint')), findsOneWidget);
      await _checkWholeScreen(tester, LeaderMessagesPage);
      await _tap(tester, LeaderMessagesPage, 'messages.search');
      expect(find.byKey(const Key('messages.searchField')), findsNothing);

      // «Ota-onalar» (bittasi ochilgan) va «Xodimlar».
      await _tap(tester, LeaderMessagesPage, 'segment.parents');
      await _tap(tester, LeaderMessagesPage, 'announcement.a1');
      expect(find.byKey(const Key('announcement.a3')), findsOneWidget);
      await _checkWholeScreen(tester, LeaderMessagesPage);
      await _tap(tester, LeaderMessagesPage, 'segment.staff');
      expect(find.byKey(const Key('announcement.a2')), findsOneWidget);
      await _checkWholeScreen(tester, LeaderMessagesPage);

      // D07 bildirilgan suhbat.
      await _tap(tester, LeaderMessagesPage, 'segment.leadership');
      await _tap(tester, LeaderMessagesPage, 'messages.escalation.x1');
      // Suhbat oxiridan ochiladi; tekshiruv tepadan boshlanadi va tepada tugaydi.
      expect(find.byType(LeaderEscalationPage), findsOneWidget);
      await _checkWholeScreen(tester, LeaderEscalationPage);
      expect(find.byKey(const Key('escalation.via')), findsOneWidget);
      expect(find.byKey(const Key('escalation.resolve')), findsOneWidget);
      await _tap(tester, LeaderEscalationPage, 'escalation.back');

      // D08 yangi e'lon (sinflar, shoshilinch) va D09 tasdiq varag'i.
      await _tap(tester, LeaderMessagesPage, 'messages.announce');
      await _tap(tester, AnnouncePage, 'announce.target.classes');
      await _tap(tester, AnnouncePage, 'announce.class.c-7a');
      await _tap(tester, AnnouncePage, 'announce.students');
      await _tap(tester, AnnouncePage, 'announce.urgent');
      await _enter(tester, 'announce.title', "Ota-onalar majlisi: yarim yillik natijalar va qishki ta'til");
      await _enter(tester, 'announce.body', _longText);
      await tester.pumpAndSettle();
      await _checkWholeScreen(tester, AnnouncePage);
      await _tap(tester, AnnouncePage, 'announce.send');
      expect(find.byKey(const Key('announce.sheet')), findsOneWidget);
      expect(find.byKey(const Key('announce.sheet.urgent')), findsOneWidget);
      // Qamrov: son va so'z bo'linmaydi, har bir qator katta shriftda ham ko'pi bilan ikki qator.
      expect(find.text("1648\u00A0ota-ona · 1540\u00A0o'quvchi"), findsOneWidget);
      expect(find.text('1612\u00A0ilovada, 1036\u00A0SMS'), findsOneWidget);
      for (final key in ['announce.sheet.reach', 'announce.sheet.channels']) {
        expect(_lineCount(tester, find.byKey(Key(key))), lessThanOrEqualTo(2), reason: key);
      }
      _expectReadable(tester);

      expect(tester.takeException(), isNull);
    });
  }
}
