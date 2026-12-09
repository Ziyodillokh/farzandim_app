// «Sababli» arizalar (E24, TZ U35): ro'yxat, ariza sahifasi (izoh faqat sinf rahbariga), tasdiq bir bosishda, rad etish
// sabab bilan, «Ma'lumotnoma ko'rildi» (rad etilganga 409), boshqa joyda ko'rib chiqilgan (409), push manzili.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_labels.dart';
import 'package:farzandim_teacher/features/classes/presentation/absence_notice_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/absence_notice_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/absence_notices_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_confirm_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import 'requests_support.dart';
import 'support.dart';

Finder _in(String section, String item) =>
    find.descendant(of: find.byKey(Key(section)), matching: find.byKey(Key(item)));

GSwitch _certificate(WidgetTester tester) => tester.widget<GSwitch>(find.byKey(const Key('notice.certificate')));

void main() {
  late RecordingServer server;

  setUp(() => server = requestsServer());

  Future<void> openList(WidgetTester tester) async {
    await pumpTeacherApp(tester, server);
    await goTo(tester, AppRoutes.absenceNotices);
  }

  Future<void> openNotice(WidgetTester tester, String id) async {
    await openList(tester);
    await tester.tap(find.byKey(Key('notices.item.$id')));
    await tester.pumpAndSettle();
  }

  testWidgets("/classes/absence-notices — E24 ro'yxati: kutilayotganlar yuqorida, ko'rib chiqilganlar pastda", (
    tester,
  ) async {
    await openList(tester);

    expect(find.byType(AbsenceNoticesPage), findsOneWidget);
    expect(find.byType(ClassPage), findsNothing);
    expect(find.text(titleWithCount('Kutilmoqda', 1).toUpperCase()), findsOneWidget);
    expect(find.text(titleWithCount("Ko'rib chiqilgan", 2).toUpperCase()), findsOneWidget);
    expect(_in('notices.pending', 'notices.item.n1'), findsOneWidget);
    expect(_in('notices.decided', 'notices.item.n2'), findsOneWidget);
    expect(_in('notices.decided', 'notices.item.n3'), findsOneWidget);
    expect(find.text('6-B · Kasallik · Bugun'), findsWidgets);
    expect(find.text('6-B · Kasallik · 07.12–08.12'), findsOneWidget);
    expect(find.text('Tasdiqlangan'), findsOneWidget);
    expect(find.text('Rad etilgan'), findsOneWidget);
  });

  testWidgets("ariza yo'q — bo'sh holat", (tester) async {
    server.on('GET', noticesPath, () => (status: 200, body: <Object?>[]));
    await openList(tester);

    expect(find.byKey(const Key('notices.empty')), findsOneWidget);
  });

  testWidgets("yuklab bo'lmadi — xato va «Qayta urinish»; ikkinchi urinishda ro'yxat", (tester) async {
    var fail = true;
    server.on(
      'GET',
      noticesPath,
      () => fail ? FakeServer.error(503, 'UNAVAILABLE') : (status: 200, body: noticesBody()),
    );
    await openList(tester);
    expect(find.byKey(const Key('notices.error')), findsOneWidget);

    fail = false;
    await tester.tap(find.byKey(const Key('notices.retry')));
    await settleRequests(tester);

    expect(find.byKey(const Key('notices.error')), findsNothing);
    expect(find.byKey(const Key('notices.item.n1')), findsOneWidget);
  });

  testWidgets("ariza sahifasi: o'quvchi, yuborgan, sabab va kunlar, izoh «Faqat sinf rahbari ko'radi»", (tester) async {
    await openNotice(tester, 'n1');

    expect(find.byType(AbsenceNoticePage), findsOneWidget);
    expect(find.text('Karimova Aziza'), findsOneWidget);
    expect(find.text('6-B · Karimova Dilnoza yubordi'), findsOneWidget);
    expect(find.text('Kasallik'), findsOneWidget);
    expect(find.text('Bugun'), findsOneWidget);
    expect(find.text('1 kun'), findsOneWidget);
    expect(find.byKey(const Key('notice.note')), findsOneWidget);
    expect(find.text("Faqat sinf rahbari ko'radi"), findsOneWidget);
    expect(find.text('Shifokorga boradi, 2-darsdan keyin keladi.'), findsOneWidget);
    expect(find.byKey(const Key('notice.paused')), findsOneWidget);
    // Yuborilgan vaqt: 02:40 UTC → 07:40 Toshkent.
    expect(find.text('07:40'), findsOneWidget);

    await tester.tap(backButton);
    await tester.pumpAndSettle();
    expect(find.byType(AbsenceNoticesPage), findsOneWidget);
  });

  testWidgets("izohsiz ariza — izoh kartasi yo'q; oraliq — «N kun»", (tester) async {
    await openNotice(tester, 'n2');

    expect(find.byKey(const Key('notice.note')), findsNothing);
    expect(find.text('07.12–08.12'), findsOneWidget);
    expect(find.text('2 kun'), findsOneWidget);
    expect(find.byKey(const Key('notice.decision')), findsOneWidget);
    expect(find.byKey(const Key('notice.approve')), findsNothing);
  });

  testWidgets("tasdiqlash — bir bosish (PIN so'ralmaydi), `approve: true`", (tester) async {
    server.on('POST', noticeDecisionPath('n1'), () => (status: 200, body: noticeJson('n1', status: 'CONFIRMED')));
    await openNotice(tester, 'n1');

    await tester.tap(find.byKey(const Key('notice.approve')));
    await settleRequests(tester);

    expect(find.byType(PinConfirmPage, skipOffstage: false), findsNothing);
    expect(server.lastBody('POST', noticeDecisionPath('n1')), {'approve': true});
    expect(find.text(noticeConfirmedText), findsOneWidget);
    expect(find.byKey(const Key('notice.approve')), findsNothing);
    expect(find.textContaining('Tasdiqlangan · 07:52 · Tosheva Malika'), findsOneWidget);
  });

  testWidgets('rad etish — sababsiz yuborilmaydi; sabab bilan `approve: false` va `rejectReason`', (tester) async {
    server.on('POST', noticeDecisionPath('n1'), () => (status: 200, body: noticeJson('n1', status: 'REJECTED')));
    await openNotice(tester, 'n1');

    await tester.tap(find.byKey(const Key('notice.reject')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('noticeReject.reason')), findsOneWidget);

    await tester.tap(find.byKey(const Key('noticeReject.send')));
    await settleRequests(tester);
    expect(find.text('Sababni yozing.'), findsOneWidget);
    expect(server.count('POST', noticeDecisionPath('n1')), 0);

    await tester.enterText(find.byKey(const Key('noticeReject.reason')), "  Ma'lumotnoma keltiring  ");
    await tester.tap(find.byKey(const Key('noticeReject.send')));
    await settleRequests(tester);

    expect(server.lastBody('POST', noticeDecisionPath('n1')), {
      'approve': false,
      'rejectReason': "Ma'lumotnoma keltiring",
    });
    expect(find.byKey(const Key('noticeReject.reason')), findsNothing);
    expect(find.text(noticeRejectedText), findsOneWidget);
    expect(find.textContaining("Sabab: Ma'lumotnoma keltiring"), findsOneWidget);
  });

  testWidgets("«Ma'lumotnoma ko'rildi» — bir marta yoqiladi (tanasiz POST), keyin kalit yopiq", (tester) async {
    server.on(
      'POST',
      certificatePath('n1'),
      () => (status: 200, body: noticeJson('n1', certificateSeenAt: '2026-12-09T03:00:00.000Z')),
    );
    await openNotice(tester, 'n1');
    expect(_certificate(tester).value, isFalse);
    expect(find.text("Qog'oz ma'lumotnomani ko'rganingizda belgilang"), findsOneWidget);

    await tester.tap(find.byKey(const Key('notice.certificate')));
    await settleRequests(tester);

    expect(server.count('POST', certificatePath('n1')), 1);
    expect(server.lastBody('POST', certificatePath('n1')), isNull);
    expect(_certificate(tester).value, isTrue);
    expect(_certificate(tester).onChanged, isNull);
    expect(find.text('Belgilandi 08:00'), findsOneWidget);
  });

  testWidgets("rad etilgan arizada kalit yopiq; panelda rad etilgan bo'lsa (409) — xabar va joriy holat", (
    tester,
  ) async {
    await openNotice(tester, 'n3');
    expect(_certificate(tester).onChanged, isNull);
    expect(find.text('Rad etilgan arizaga belgilanmaydi'), findsOneWidget);

    await tester.tap(backButton);
    await tester.pumpAndSettle();
    server
      ..on('GET', noticesPath, () => (status: 200, body: noticesBody(n1Status: 'REJECTED')))
      ..on('POST', certificatePath('n1'), () => alreadyHandled('REJECTED'));
    await tester.tap(find.byKey(const Key('notices.item.n1')));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('notice.certificate')));
    await settleRequests(tester);

    expect(server.count('POST', certificatePath('n1')), 1);
    expect(find.text(noticeRejectedCertificateText), findsOneWidget);
    expect(find.byKey(const Key('notice.decision')), findsOneWidget);
    expect(find.byKey(const Key('notice.approve')), findsNothing);
    expect(_certificate(tester).onChanged, isNull);
  });

  testWidgets("panelda ko'rib chiqilgan (409) — xato emas: joriy holat va xabar", (tester) async {
    await openNotice(tester, 'n1');
    server
      ..on('GET', noticesPath, () => (status: 200, body: noticesBody(n1Status: 'CONFIRMED')))
      ..on('POST', noticeDecisionPath('n1'), () => alreadyHandled('CONFIRMED'));

    await tester.tap(find.byKey(const Key('notice.approve')));
    await settleRequests(tester);

    expect(find.text(noticeStaleText), findsOneWidget);
    expect(find.byKey(const Key('notice.decision')), findsOneWidget);
    expect(find.byKey(const Key('notice.approve')), findsNothing);
  });

  group('push manzili', () {
    testWidgets("`/classes/absence-notices/:id` — ariza sahifasi to'g'ridan-to'g'ri; «Orqaga» — ro'yxat", (
      tester,
    ) async {
      await pumpTeacherApp(tester, server);
      await goTo(tester, AppRoutes.absenceNotice('n1'));

      expect(find.byType(AbsenceNoticePage), findsOneWidget);
      expect(find.text('Karimova Aziza'), findsOneWidget);

      await tester.tap(backButton);
      await tester.pumpAndSettle();
      await settleRequests(tester);
      expect(find.byType(AbsenceNoticesPage), findsOneWidget);
    });

    testWidgets("ariza ro'yxatda yo'q (eski yoki boshqa sinfniki) — tushunarli izoh", (tester) async {
      await pumpTeacherApp(tester, server);
      await goTo(tester, AppRoutes.absenceNotice('n-old'));

      expect(find.byKey(const Key('notice.missing')), findsOneWidget);
      expect(find.text(noticeMissingText), findsOneWidget);
    });
  });
}
