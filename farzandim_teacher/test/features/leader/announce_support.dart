// Yangi e'lon testlari uchun yordamchilar: formani ochish, maydonlarni to'ldirish va «Yuborish» → varaq → PIN.

import 'package:farzandim_teacher/features/leader/presentation/announce_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_confirm_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import '../attendance/support.dart';
import 'messages_support.dart';
import 'support.dart';

/// Formadagi matn maydoni.
Finder announceField(String key) => find.descendant(of: find.byKey(Key(key)), matching: find.byType(EditableText));

/// PIN / barmoq izi oynasi.
final Finder pinPage = find.byType(PinConfirmPage, skipOffstage: false);

/// Rejalashtirilgan vasiy e'loni (sukut bo'yicha server shunday qaytaradi).
Reply scheduledReply() => (
  status: 201,
  body: guardianAnnouncementJson('a9', status: 'SCHEDULED', scheduledAt: '2026-12-09T10:55'),
);

/// «Xabarlar» → «Yangi e'lon»; server e'lonni rejalashtirilgan deb qaytaradi ([scheduledReply]).
Future<RecordingServer> openCompose(WidgetTester tester, {RecordingServer? server}) async {
  final recording = (server ?? leaderMessagesServer())..on('POST', announcementsPath, scheduledReply);
  await pumpLeaderApp(tester, recording);
  await openTab(tester, 'Xabarlar');
  await tester.tap(find.byKey(const Key('messages.announce')));
  await settle(tester);
  expect(find.byType(AnnouncePage), findsOneWidget);
  return recording;
}

/// Ro'yxatda ko'rinmasa — aylantirib, keyin bosadi.
Future<void> tapVisible(WidgetTester tester, String key) async {
  final target = find.byKey(Key(key));
  if (target.evaluate().isEmpty) {
    await tester.scrollUntilVisible(target, 200, scrollable: find.byType(Scrollable).first);
  }
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
  await tester.tap(target);
  await settle(tester);
}

/// Sarlavha va matn.
Future<void> writeAnnouncement(
  WidgetTester tester, {
  String title = 'Qisqartirilgan kun',
  String body = 'Darslar 12:30 da tugaydi.',
}) async {
  await tester.enterText(announceField('announce.title'), title);
  await tester.enterText(announceField('announce.body'), body);
  await tester.pump();
}

/// «Yuborish» → varaq → «Tasdiqlash» → PIN.
Future<void> sendWithPin(WidgetTester tester) async {
  await tapVisible(tester, 'announce.send');
  expect(find.byKey(const Key('announce.sheet')), findsOneWidget);
  await tester.tap(find.byKey(const Key('announce.confirm')));
  await settle(tester);
  expect(pinPage, findsOneWidget);
  await enterPin(tester, testPin);
  await settle(tester);
}
