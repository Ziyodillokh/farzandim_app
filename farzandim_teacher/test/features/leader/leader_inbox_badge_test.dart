// Rahbar «Xabarlar» nishoni: menyu tabida va «Rahbariyatga» bo'limida — ochiq bildirilgan suhbatlar (faqat direktor) +
// o'qilmagan to'g'ridan-to'g'ri suhbatlar. `403` — shu qism tegishli emas (nishonda yo'q, xato yo'q). Ilova qaytganda,
// tegishli push kelganda, suhbat o'qilganda va bildirilgan suhbat hal qilinganda yangilanadi.

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/push_arrivals.dart';
import 'package:farzandim_teacher/app/router.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import '../classes/support.dart' show backButton;
import '../messages/thread_fixtures.dart';
import 'messages_support.dart';
import 'support.dart';

final Finder _tabCount = find.descendant(
  of: find.byKey(const Key('shell.tabs')),
  matching: find.byKey(const Key('tab.count')),
);

/// Menyudagi nishon yozuvi (`null` — nishon yo'q).
String? _badge(WidgetTester tester) => _tabCount.evaluate().isEmpty
    ? null
    : tester.widget<Text>(find.descendant(of: _tabCount, matching: find.byType(Text))).data;

/// Nishon uchun bildirilganlar so'rovlari (`limit=1`).
List<Map<String, Object?>> _badgeEscalationQueries(RecordingServer server) => [
  for (var i = 0; i < server.calls.length; i++)
    if (server.calls[i] == 'GET $escalationsPath' && server.queries[i]['limit'] == '1') server.queries[i],
];

/// [open] ochiq bildirilgan, [unread] o'qilmagan o'z suhbati — javob har so'rovda qayta o'qiladi.
RecordingServer _server({required int Function() open, required int Function() unread, String role = 'DIRECTOR'}) =>
    leaderMessagesServer(role: role)
      ..on(
        'GET',
        escalationsPath,
        () => (status: 200, body: escalationPageJson([escalationJson('x1'), escalationJson('x2')], open: open())),
      )
      ..on('GET', threadSummaryPath, () => (status: 200, body: {'unread': unread(), 'open': 1}));

PushArrivals _arrivals(WidgetTester tester) =>
    ProviderScope.containerOf(tester.element(find.byKey(const Key('shell.tabs')))).read(pushArrivalsProvider);

PushOpen _staffPush(String kind) => PushOpen('STAFF_PUSH', {'type': 'STAFF_PUSH', 'kind': kind, 'threadId': 'd1'});

void main() {
  testWidgets("direktor: nishon — ochiq bildirilganlar + o'qilmaganlar, «Rahbariyatga» yorlig'i bilan bir xil", (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    final server = leaderMessagesServer();
    await pumpLeaderApp(tester, server);

    expect(_badge(tester), '3', reason: "2 ochiq bildirilgan + 1 o'qilmagan; «Maktab» tabida ham ko'rinadi");
    expect(find.bySemanticsLabel('Xabarlar, 3 ta yangi'), findsOneWidget);
    expect(_badgeEscalationQueries(server), [
      {'status': 'OPEN', 'limit': '1'},
    ]);
    expect(server.count('GET', threadSummaryPath), 1);

    await openTab(tester, 'Xabarlar');
    expect(find.text('Rahbariyatga · 3'), findsOneWidget);
    semantics.dispose();
  });

  testWidgets("admin: bildirilganlar so'ralmaydi — nishonda faqat o'qilmaganlar", (tester) async {
    final server = leaderMessagesServer(role: 'ADMIN');
    await pumpLeaderApp(tester, server);

    expect(_badge(tester), '1');
    await openTab(tester, 'Xabarlar');
    expect(server.count('GET', escalationsPath), 0);
    expect(find.text('Rahbariyatga · 1'), findsOneWidget);
  });

  testWidgets("o'qilmaganlar 403 — nishonda qatnashmaydi, xato ko'rsatilmaydi", (tester) async {
    final server = leaderMessagesServer()..on('GET', threadSummaryPath, () => FakeServer.error(403, 'FORBIDDEN'));
    await pumpLeaderApp(tester, server);

    expect(_badge(tester), '2');
    await openTab(tester, 'Xabarlar');
    expect(find.text('Rahbariyatga · 2'), findsOneWidget);
    expect(find.byType(SnackBar), findsNothing);
    expect(find.byKey(const Key('messages.direct.error')), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets("bildirilganlar 403 — nishonda qatnashmaydi, bo'limda «faqat direktor» izohi", (tester) async {
    final server = leaderMessagesServer()..on('GET', escalationsPath, () => FakeServer.error(403, 'FORBIDDEN'));
    await pumpLeaderApp(tester, server);

    expect(_badge(tester), '1');
    await openTab(tester, 'Xabarlar');
    expect(find.text('Rahbariyatga · 1'), findsOneWidget);
    expect(find.byKey(const Key('messages.directorOnly')), findsOneWidget);
    expect(find.byType(SnackBar), findsNothing);
  });

  testWidgets("ikkalasi 403 yoki hammasi o'qilgan — nishon yo'q", (tester) async {
    final server = leaderMessagesServer()
      ..on('GET', escalationsPath, () => FakeServer.error(403, 'FORBIDDEN'))
      ..on('GET', threadSummaryPath, () => FakeServer.error(403, 'FORBIDDEN'));
    await pumpLeaderApp(tester, server);
    expect(_badge(tester), isNull);
    await openTab(tester, 'Xabarlar');
    expect(find.text('Rahbariyatga'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await pumpLeaderApp(tester, _server(open: () => 0, unread: () => 0));
    expect(_badge(tester), isNull);
  });

  testWidgets("ko'p bo'lsa — «99+»", (tester) async {
    await pumpLeaderApp(tester, _server(open: () => 80, unread: () => 40));
    expect(_badge(tester), '99+');
  });

  testWidgets("ilova oldingi planga qaytganda — qayta so'raladi", (tester) async {
    var unread = 1;
    final server = _server(open: () => 2, unread: () => unread);
    await pumpLeaderApp(tester, server);
    expect(_badge(tester), '3');

    unread = 4;
    const [
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.paused,
    ].forEach(tester.binding.handleAppLifecycleStateChanged);
    await tester.pump();
    const [
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ].forEach(tester.binding.handleAppLifecycleStateChanged);
    await settle(tester);

    expect(server.count('GET', threadSummaryPath), 2);
    expect(_badgeEscalationQueries(server), hasLength(2));
    expect(_badge(tester), '6');
  });

  testWidgets("push: ota-onadan xabar — o'qilmaganlar, bildirilgan suhbat — ochiqlar; boshqasi — hech narsa", (
    tester,
  ) async {
    var open = 2;
    var unread = 1;
    final server = _server(open: () => open, unread: () => unread);
    await pumpLeaderApp(tester, server);
    final arrivals = _arrivals(tester)..add(_staffPush('ROLLCALL'));
    await settle(tester);
    expect(server.count('GET', threadSummaryPath), 1);
    expect(_badgeEscalationQueries(server), hasLength(1));

    unread = 2;
    arrivals.add(_staffPush('PARENT_MESSAGE'));
    await settle(tester);
    expect(server.count('GET', threadSummaryPath), 2);
    expect(_badgeEscalationQueries(server), hasLength(1));
    expect(_badge(tester), '4');

    open = 3;
    arrivals.add(_staffPush('THREAD_ESCALATED'));
    await settle(tester);
    expect(_badgeEscalationQueries(server), hasLength(2));
    expect(server.count('GET', threadSummaryPath), 2);
    expect(_badge(tester), '5');
  });

  testWidgets("o'z suhbati o'qilganda — nishon kamayadi", (tester) async {
    var unread = 1;
    final server = _server(open: () => 2, unread: () => unread)
      ..on('GET', '$threadsPath/d1', () => (status: 200, body: detailJson('d1', unread: 1)))
      ..on('POST', '$threadsPath/d1/read', () {
        unread = 0;
        return (status: 200, body: {'readAt': '2026-12-09T05:00:00.000Z'});
      });
    await pumpLeaderApp(tester, server);
    await openTab(tester, 'Xabarlar');
    expect(find.text('Rahbariyatga · 3'), findsOneWidget);

    await tester.tap(find.byKey(const Key('messages.direct.d1')));
    await settle(tester);
    expect(find.byType(ThreadPage), findsOneWidget);
    expect(server.count('POST', '$threadsPath/d1/read'), 1);
    expect(server.count('GET', threadSummaryPath), 2);

    await tester.tap(backButton.first);
    await settle(tester);
    expect(_badge(tester), '2');
    expect(find.text('Rahbariyatga · 2'), findsOneWidget);
  });

  testWidgets('bildirilgan suhbat hal qilinganda — nishon kamayadi', (tester) async {
    var open = 2;
    final server = _server(open: () => open, unread: () => 1)
      ..on('POST', escalationResolvePath('x1'), () {
        open = 1;
        return (status: 200, body: escalationDetailJson('x1', status: 'RESOLVED'));
      });
    await pumpLeaderApp(tester, server);
    await openTab(tester, 'Xabarlar');

    await tester.tap(find.byKey(const Key('messages.escalation.x1')));
    await settle(tester);
    await tester.tap(find.byKey(const Key('escalation.resolve')));
    await settle(tester);

    expect(_badgeEscalationQueries(server), hasLength(2));
    // Suhbat oxiridan ochiladi — «Orqaga» ro'yxat tepasida, qurilmagan; router orqali qaytiladi.
    ProviderScope.containerOf(tester.element(find.byType(UstozApp))).read(routerProvider).pop();
    await settle(tester);
    expect(_badge(tester), '2');
    expect(find.text('Rahbariyatga\u00A0·\u00A02'), findsOneWidget);
  });
}
