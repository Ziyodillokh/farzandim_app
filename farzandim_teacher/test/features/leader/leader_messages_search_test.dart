// «Xabarlar» lupasi (D06): «Rahbariyatga» bo'limida o'quvchi, sinf, ustoz yoki ota-ona ismi bo'yicha — ustozlar
// bildirgan suhbatlar (`/leader/escalations?search=`) va to'g'ridan-to'g'ri suhbatlar (`/parent-threads?search=`).
// Yozish to'xtagach ~300 ms; 2 harfdan kam — so'rov yo'q, izoh, ro'yxatlar qidiruvsiz; eski so'rov javobi ekranga
// chiqmaydi; yopilsa — qidiruvsiz ro'yxat.

import 'dart:async';

import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import '../messages/thread_fixtures.dart';
import 'messages_support.dart';
import 'support.dart';

Finder _field() =>
    find.descendant(of: find.byKey(const Key('messages.searchField')), matching: find.byType(EditableText));

List<Map<String, Object?>> _queries(FakeServer server, String path) => [
  for (final (index, call) in server.calls.indexed)
    if (call == 'GET $path') server.queries[index],
];

/// Qidiruvga qarab javob: «Karimova» — faqat x2; boshqa matn — hech narsa; qidiruvsiz — ikkalasi.
RecordingServer _searchServer() {
  final server = leaderMessagesServer();
  return server
    ..on('GET', escalationsPath, () {
      final search = server.queries.last['search'];
      final all = [
        escalationJson('x1'),
        escalationJson('x2', guardian: 'Karimova Dilnoza', student: 'Karimova Aziza', className: '6-B'),
      ];
      final items = switch (search) {
        null => all,
        'Karimova' => [all.last],
        _ => <Map<String, Object?>>[],
      };
      return (status: 200, body: escalationPageJson(items));
    })
    ..on('GET', threadsPath, () {
      final search = server.queries.last['search'];
      return (status: 200, body: pageJson(search == null ? [threadJson('d1', unread: 1)] : const [], open: 1));
    });
}

Future<RecordingServer> _openSearch(WidgetTester tester, {RecordingServer? server}) async {
  final recording = server ?? _searchServer();
  await pumpLeaderApp(tester, recording);
  await openTab(tester, 'Xabarlar');
  await tester.tap(find.byKey(const Key('messages.search')));
  await settle(tester);
  return recording;
}

Future<void> _type(WidgetTester tester, String text) async {
  await tester.enterText(_field(), text);
  await tester.pump();
}

/// Kutish (300 ms) tugaydi va javob keladi.
Future<void> _afterDebounce(WidgetTester tester) async {
  await tester.pump(const Duration(milliseconds: 300));
  await settle(tester);
}

void main() {
  testWidgets("lupa faqat «Rahbariyatga» bo'limida; maydon va «Kamida 2 ta harf» izohi", (tester) async {
    await pumpLeaderApp(tester, _searchServer());
    await openTab(tester, 'Xabarlar');
    expect(find.byKey(const Key('messages.search')), findsOneWidget);
    expect(find.byKey(const Key('messages.searchField')), findsNothing);

    await tester.tap(find.byKey(const Key('segment.parents')));
    await settle(tester);
    expect(find.byKey(const Key('messages.search')), findsNothing);

    await tester.tap(find.byKey(const Key('segment.leadership')));
    await settle(tester);
    await tester.tap(find.byKey(const Key('messages.search')));
    await settle(tester);
    expect(find.byKey(const Key('messages.searchField')), findsOneWidget);
    expect(find.byKey(const Key('messages.searchHint')), findsOneWidget);
    expect(find.textContaining('Kamida 2 ta harf yozing'), findsOneWidget);
  });

  testWidgets("1 harf — so'rov yo'q, ro'yxatlar qidiruvsiz; 2+ harf — 300 ms dan keyin ikkala ro'yxatda", (
    tester,
  ) async {
    final server = await _openSearch(tester);
    final escalationsBefore = _queries(server, escalationsPath).length;
    final threadsBefore = _queries(server, threadsPath).length;

    await _type(tester, ' K ');
    await _afterDebounce(tester);
    expect(_queries(server, escalationsPath).length, escalationsBefore);
    expect(_queries(server, threadsPath).length, threadsBefore);
    expect(find.byKey(const Key('messages.searchHint')), findsOneWidget);
    expect(find.byKey(const Key('messages.escalation.x1')), findsOneWidget);

    await _type(tester, '  Karimova ');
    // Kutish tugamaguncha so'rov ketmaydi.
    await tester.pump(const Duration(milliseconds: 200));
    expect(_queries(server, escalationsPath).length, escalationsBefore);
    await _afterDebounce(tester);

    expect(_queries(server, escalationsPath).last, {'status': 'OPEN', 'page': '1', 'search': 'Karimova'});
    expect(_queries(server, threadsPath).last, containsPair('search', 'Karimova'));
    expect(find.byKey(const Key('messages.searchHint')), findsNothing);
    expect(find.byKey(const Key('messages.escalation.x2')), findsOneWidget);
    expect(find.byKey(const Key('messages.escalation.x1')), findsNothing);
    expect(find.byKey(const Key('messages.direct.empty')), findsOneWidget);
    expect(find.text("Qidiruv bo'yicha murojaat topilmadi."), findsOneWidget);
    // Qidiruvda ochiqlar soni yozilmaydi (u qidiruvsiz son).
    expect(find.text('USTOZLAR YUBORDI'), findsOneWidget);
  });

  testWidgets("matn o'zgarsa eski javob ekranga chiqmaydi", (tester) async {
    final server = _searchServer();
    final slow = Completer<Reply>();
    server.on('GET', escalationsPath, () {
      final search = server.queries.last['search'];
      if (search == 'Rahimov') return slow.future;
      return (
        status: 200,
        body: escalationPageJson([
          if (search == 'Karimova')
            escalationJson('x2', guardian: 'Karimova Dilnoza', student: 'Karimova Aziza', className: '6-B')
          else if (search == null)
            escalationJson('x1'),
        ]),
      );
    });
    await _openSearch(tester, server: server);

    await _type(tester, 'Rahimov');
    // Javob kelmagan — kutish belgisi aylanib turadi (pumpAndSettle tugamaydi).
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pump(const Duration(milliseconds: 1));
    expect(server.queries.last['search'], 'Rahimov');
    await _type(tester, 'Karimova');
    await _afterDebounce(tester);
    expect(find.byKey(const Key('messages.escalation.x2')), findsOneWidget);

    // Kech kelgan eski javob — ko'rsatilmaydi.
    slow.complete((status: 200, body: escalationPageJson([escalationJson('x1')])));
    await settle(tester);
    expect(find.byKey(const Key('messages.escalation.x2')), findsOneWidget);
    expect(find.byKey(const Key('messages.escalation.x1')), findsNothing);
  });

  testWidgets("lupa yopilsa — maydon yo'qoladi, ro'yxatlar qidiruvsiz", (tester) async {
    final server = await _openSearch(tester);
    await _type(tester, 'zz-yoq');
    await _afterDebounce(tester);
    expect(find.byKey(const Key('messages.escalations.empty')), findsOneWidget);
    expect(find.text("Qidiruv bo'yicha bildirilgan suhbat topilmadi."), findsOneWidget);

    await tester.tap(find.byKey(const Key('messages.search')));
    await settle(tester);
    expect(find.byKey(const Key('messages.searchField')), findsNothing);
    expect(find.byKey(const Key('messages.escalation.x1')), findsOneWidget);
    expect(_queries(server, escalationsPath).last.containsKey('search'), isFalse);
  });

  test("ombor: `search` faqat matn bo'lsa yuboriladi", () async {
    final server = RecordingServer()
      ..on('GET', escalationsPath, () => (status: 200, body: escalationPageJson(const [])));
    final repository = LeaderMessagesRepository(signedInCore(server).api);

    await repository.escalations(query: const ThreadQuery(ThreadFilter.resolved, search: '  7-A '));
    await repository.escalations(query: const ThreadQuery(ThreadFilter.open, search: '   '), page: 2);

    expect(_queries(server, escalationsPath), [
      {'status': 'RESOLVED', 'page': '1', 'search': '7-A'},
      {'status': 'OPEN', 'page': '2'},
    ]);
  });
}
