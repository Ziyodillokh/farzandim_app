// Tasdiq varag'idagi qamrov (D09, `GET /leader/announcements/reach`, backend PR #120 — bu yerda soxta server): necha
// ota-ona (ilovada / SMS), o'quvchi yoki xodimga yetadi va qachon ketadi. Qamrov yuklanmasa ham varaq ochiladi va e'lon
// yuboriladi; «Shoshilinch» tanaffus vaqtiga qaramaydi.

import 'dart:async';
import 'dart:io';

import 'package:farzandim_teacher/features/leader/presentation/announce_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import '../attendance/support.dart';
import 'announce_support.dart';
import 'messages_support.dart';
import 'support.dart';

final Finder _sheet = find.byKey(const Key('announce.sheet'));

Finder _inSheet(String text) => find.descendant(of: _sheet, matching: find.text(text));

Map<String, Object?> _reachQuery(RecordingServer server) {
  final index = server.calls.lastIndexOf('GET $announcementReachPath');
  return index < 0 ? const {} : server.queries[index];
}

/// Varaq ochilgan holda «Tasdiqlash» → PIN; e'lon yuborilib, forma yopiladi.
Future<void> _confirmAndSend(WidgetTester tester, RecordingServer server) async {
  await tester.tap(find.byKey(const Key('announce.confirm')));
  await settle(tester);
  expect(pinPage, findsOneWidget);
  await enterPin(tester, testPin);
  await settle(tester);
  expect(server.count('POST', announcementsPath), 1);
  expect(find.byType(AnnouncePage), findsNothing);
}

void main() {
  testWidgets("butun maktab: necha ota-ona, ilovada / SMS va tanaffus vaqti; so'rov — qayta tasdiqsiz", (tester) async {
    final server = await openCompose(tester);
    await writeAnnouncement(tester);
    await tapVisible(tester, 'announce.send');

    expect(_reachQuery(server), {'target': 'SCHOOL', 'includeStudents': 'false'});
    expect(server.last('GET', announcementReachPath)!.headers['X-Step-Up'], isNull);
    expect(_inSheet('Butun maktab'), findsOneWidget);
    expect(_inSheet('312 ota-ona'), findsOneWidget, reason: "o'quvchilarga yuborilmasa — ularning soni yo'q");
    expect(_inSheet('280 ilovada, 32 SMS'), findsOneWidget);
    expect(_inSheet('Tanaffusda · 08:45'), findsOneWidget);
    expect(find.byKey(const Key('announce.sheet.reach.loading')), findsNothing);

    await _confirmAndSend(tester, server);
  });

  testWidgets("sinflar va o'quvchilar: sinflar vergul bilan so'raladi, o'quvchilar soni chiqadi", (tester) async {
    final server = await openCompose(tester);
    await tapVisible(tester, 'announce.target.classes');
    await writeAnnouncement(tester);
    await tapVisible(tester, 'announce.class.c-7a');
    await tapVisible(tester, 'announce.class.c-5a');
    await tapVisible(tester, 'announce.students');
    await tapVisible(tester, 'announce.send');

    expect(_reachQuery(server), {'target': 'CLASSES', 'classIds': 'c-5a,c-7a', 'includeStudents': 'true'});
    expect(_inSheet("312 ota-ona · 540 o'quvchi"), findsOneWidget);
    expect(_inSheet('280 ilovada, 32 SMS'), findsOneWidget);
  });

  testWidgets("xodimlarga: «54 xodim», har biriga o'z tanaffusida — bitta vaqt yo'q", (tester) async {
    final server = await openCompose(tester);
    await tapVisible(tester, 'announce.target.staff');
    await writeAnnouncement(tester);
    await tapVisible(tester, 'announce.send');

    expect(_reachQuery(server), {'target': 'STAFF'});
    expect(_inSheet('54 xodim'), findsOneWidget);
    expect(_inSheet("Lentada darhol, push — har biriga o'z tanaffusida"), findsOneWidget);
    expect(find.byKey(const Key('announce.sheet.channels')), findsNothing);
  });

  testWidgets("tanaffus kutilmasa (dars yo'q) — «Hozir»; hammasi ilovada bo'lsa SMS yozilmaydi", (tester) async {
    final server = leaderMessagesServer()
      ..on(
        'GET',
        announcementReachPath,
        () => (status: 200, body: guardianReachJson(linked: 312, sms: 0, breakAt: null)),
      );
    await openCompose(tester, server: server);
    await writeAnnouncement(tester);
    await tapVisible(tester, 'announce.send');

    expect(_inSheet('Hozir'), findsOneWidget);
    expect(_inSheet('312 ilovada'), findsOneWidget);
  });

  testWidgets("«Shoshilinch»: tanaffus vaqti e'tiborsiz — darhol; sonlar qoladi", (tester) async {
    await openCompose(tester);
    await writeAnnouncement(tester);
    await tapVisible(tester, 'announce.urgent');
    await tapVisible(tester, 'announce.send');

    expect(_inSheet('Darhol — dars va sokin soatda ham'), findsOneWidget);
    expect(find.descendant(of: _sheet, matching: find.textContaining('Tanaffusda')), findsNothing);
    expect(_inSheet('312 ota-ona'), findsOneWidget);
    expect(find.byKey(const Key('announce.sheet.urgent')), findsOneWidget);
  });

  final failures = <String, FutureOr<Reply> Function()>{
    'server xatosi (503)': () => FakeServer.error(503, 'UNAVAILABLE'),
    'tarmoq xatosi': () => throw const SocketException('offline'),
    'doiradan tashqari (403)': () => FakeServer.error(403, 'FORBIDDEN'),
  };
  for (final MapEntry(key: name, value: reply) in failures.entries) {
    testWidgets("qamrov yuklanmasa ($name) — varaq sonlarsiz, e'lon baribir yuboriladi", (tester) async {
      final server = leaderMessagesServer()..on('GET', announcementReachPath, reply);
      await openCompose(tester, server: server);
      await writeAnnouncement(tester);
      await tapVisible(tester, 'announce.send');

      expect(server.count('GET', announcementReachPath), greaterThanOrEqualTo(1));
      expect(_sheet, findsOneWidget);
      expect(find.byKey(const Key('announce.sheet.reach')), findsNothing);
      expect(find.byKey(const Key('announce.sheet.channels')), findsNothing);
      expect(find.byKey(const Key('announce.sheet.reach.loading')), findsNothing);
      expect(_inSheet("Birinchi tanaffusda (dars bo'lmasa — darhol)"), findsOneWidget, reason: 'umumiy qoida');
      expect(find.byType(SnackBar), findsNothing, reason: 'qamrov xatosi — xabar emas');

      await _confirmAndSend(tester, server);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('qamrov hali hisoblanayotganda ham tasdiqlash mumkin; varaq qayta ochilsa — yangi hisob', (tester) async {
    final pending = Completer<Reply>();
    final server = leaderMessagesServer()..on('GET', announcementReachPath, () => pending.future);
    await openCompose(tester, server: server);
    await writeAnnouncement(tester);
    await tapVisible(tester, 'announce.send');

    expect(find.byKey(const Key('announce.sheet.reach.loading')), findsOneWidget);
    expect(find.byKey(const Key('announce.sheet.reach')), findsNothing);

    // Bekor qilinib, qayta ochiladi — qamrov qayta so'raladi (tanaffus vaqti o'zgargan bo'lishi mumkin).
    await tester.tap(find.byKey(const Key('announce.cancel')));
    await settle(tester);
    server.on('GET', announcementReachPath, () => reachReplyFor(server.queries.last));
    await tapVisible(tester, 'announce.send');
    expect(server.count('GET', announcementReachPath), 2);
    expect(_inSheet('312 ota-ona'), findsOneWidget);
    pending.complete((status: 200, body: guardianReachJson()));

    await _confirmAndSend(tester, server);
  });
}
