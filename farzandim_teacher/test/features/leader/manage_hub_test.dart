// «Boshqaruv» (D10): School Mode kartasi, bo'limlar ruxsatga qarab (server sonlari bilan), «Istisnolar · N» va
// «Eslatmalar» ro'yxatlari, favqulodda tasma va «Qaytarish» (PIN bilan), «Maktab» (D03) tez amallari va «Diqqat»dagi
// favqulodda bandi.

import 'package:farzandim_teacher/features/leader/domain/leader_student.dart';
import 'package:farzandim_teacher/features/leader/presentation/audit_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/emergency_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/exceptions_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/manage_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/reminders_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/payments_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/reports_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import 'manage_support.dart';
import 'support.dart';

const _nb = ' ';
const _dot = '$_nb· ';

void main() {
  testWidgets("direktor: School Mode holati, 6 bo'lim, panelga qoladiganlar", (tester) async {
    final server = manageServer();
    await openManage(tester, server);

    expect(find.byType(ManagePage), findsOneWidget);
    expect(find.text('Yoqilgan${_dot}3-dars'), findsOneWidget);
    expect(find.text('11:05${_nb}gacha${_dot}618${_nb}telefon'), findsOneWidget);
    expect(find.text('Ishlayapti'), findsOneWidget);
    expect(find.byKey(const Key('manage.mode.exceptions')), findsOneWidget);
    expect(find.byKey(const Key('emergency.band')), findsNothing);
    expect(find.byKey(const Key('manage.emergency')), findsOneWidget);
    for (final tile in ['staff', 'students', 'payments', 'reports', 'reminders', 'audit']) {
      expect(find.byKey(Key('manage.tile.$tile'), skipOffstage: false), findsOneWidget, reason: tile);
    }
    expect(find.text('5${_nb}kishi'), findsOneWidget);
    expect(find.text('Istisnolar${_dot}2'), findsOneWidget);
    // Server sonlari: o'quvchilar va kartasizlar, ochiq to'lov so'rovlari, faol eslatmalar.
    expect(find.text('648${_dot}kartasiz${_nb}5'), findsOneWidget);
    expect(find.text("2${_nb}so'rov"), findsOneWidget);
    await scrollTo(tester, find.byKey(const Key('manage.tile.reminders')));
    expect(find.text('3${_nb}faol'), findsOneWidget);
    await scrollTo(tester, find.byKey(const Key('manage.panelOnly')));
    expect(find.byKey(const Key('manage.panelOnly')), findsOneWidget);
    expect(server.count('GET', overviewPath), 1);
    expect(server.count('GET', studentsSummaryPath), 1);
    expect(server.count('GET', remindersPath), 1);
  });

  test("plitka yozuvlari: kartasiz yo'q, so'rov yo'q, faol eslatma yo'q", () {
    expect(studentsTileText(const StudentsSummary(total: 648, withoutCard: 0)), '648${_dot}kartalar joyida');
    expect(studentsTileText(const StudentsSummary(total: 648, withoutCard: 12)), '648${_dot}kartasiz${_nb}12');
    expect(paymentsTileText(0), "So'rov yo'q");
    expect(paymentsTileText(5), "5${_nb}so'rov");
    expect(remindersTileText(0), "Faol yo'q");
    expect(remindersTileText(3), '3${_nb}faol');
  });

  testWidgets("sonlar kelmasa — plitkalar oddiy yozuv bilan qoladi (xato ko'rsatilmaydi)", (tester) async {
    final server = manageServer()
      ..on('GET', studentsSummaryPath, () => FakeServer.error(500, 'INTERNAL'))
      ..on('GET', paymentsSummaryPath, () => FakeServer.error(500, 'INTERNAL'))
      ..on('GET', remindersPath, () => FakeServer.error(404, 'NOT_FOUND'));
    await openManage(tester, server);

    expect(find.text('Qidiruv va karta'), findsOneWidget);
    expect(find.text("So'rovlar va tushum"), findsOneWidget);
    await scrollTo(tester, find.byKey(const Key('manage.tile.reminders')));
    expect(find.text('Kelgusi xabarlar'), findsOneWidget);
  });

  testWidgets("«Istisnolar · 2» va «Eslatmalar» — ro'yxatlar ochiladi, orqaga — Boshqaruv", (tester) async {
    final server = manageServer();
    await openManage(tester, server);

    await tapKey(tester, 'manage.mode.exceptions');
    expect(find.byType(ExceptionsPage), findsOneWidget);
    expect(find.byKey(const Key('exceptions.item.ex-1')), findsOneWidget);
    await goBack(tester);
    expect(find.byType(ManagePage), findsOneWidget);

    await tapKey(tester, 'manage.tile.reminders');
    expect(find.byType(RemindersPage), findsOneWidget);
    expect(find.byKey(const Key('reminders.item.r1')), findsOneWidget);
    await goBack(tester);
    expect(find.byType(ManagePage), findsOneWidget);
  });

  testWidgets("bo'limlar ochiladi: xodimlar, to'lovlar, hisobotlar, audit; orqaga — Boshqaruv", (tester) async {
    final server = manageServer()
      ..on('GET', paymentsSummaryPath, () => (status: 200, body: paymentSummaryJson()))
      ..on('GET', verificationsPath, () => (status: 200, body: pageJson([verificationJson('v1')])))
      ..on('GET', paymentsPath, () => (status: 200, body: pageJson([familyJson('f1')])))
      ..on('GET', reportsPath, () => (status: 200, body: reportJson()))
      ..on('GET', auditPath, () => (status: 200, body: pageJson([auditEntryJson('a1', at: DateTime.now())])));
    await openManage(tester, server);

    final pages = {
      'staff': StaffPage,
      'payments': LeaderPaymentsPage,
      'reports': LeaderReportsPage,
      'audit': LeaderAuditPage,
    };
    for (final MapEntry(key: tile, value: page) in pages.entries) {
      await tapKey(tester, 'manage.tile.$tile');
      expect(find.byType(page), findsOneWidget, reason: tile);
      await goBack(tester);
      expect(find.byType(ManagePage), findsOneWidget, reason: tile);
    }
    expect(server.count('GET', paymentsSummaryPath), 1);
    expect(server.count('GET', reportsPath), 1);
    expect(server.count('GET', auditPath), 1);

    await tapKey(tester, 'manage.emergency');
    expect(find.byType(EmergencyPage), findsOneWidget);
  });

  testWidgets("ruxsat tor: faqat School Mode ko'rinadi — favqulodda tugmasi va bo'limlar yo'q", (tester) async {
    final server = manageServer()
      ..on('GET', mePath, () => (status: 200, body: manageMe(permissions: ['schoolMode.view'])));
    await openManage(tester, server);

    expect(find.byKey(const Key('manage.mode')), findsOneWidget);
    expect(find.byKey(const Key('manage.emergency')), findsNothing);
    expect(find.byKey(const Key('manage.tile.staff')), findsNothing);
    expect(find.byKey(const Key('manage.tile.reminders')), findsNothing);
    expect(server.count('GET', staffListPath), 0);
    expect(server.count('GET', studentsSummaryPath), 0);
    expect(server.count('GET', paymentsSummaryPath), 0);
    expect(server.count('GET', remindersPath), 0);
  });

  testWidgets("School Mode o'chirilgan va bayram kuni — tushunarli holat", (tester) async {
    final server = manageServer()
      ..on('GET', overviewPath, () => (status: 200, body: overviewJson(policyEnabled: false)));
    await openManage(tester, server);
    expect(find.text("O'chirilgan"), findsOneWidget);
    expect(find.text('Maktab panelida yoqiladi'), findsOneWidget);

    server.on(
      'GET',
      overviewPath,
      () => (
        status: 200,
        body: overviewJson(holiday: {'id': 'h1', 'date': '2026-12-09', 'name': 'Konstitutsiya kuni'}),
      ),
    );
    await tester.fling(find.byType(Scrollable).first, const Offset(0, 400), 1000);
    await settle(tester);
    expect(find.text('Bugun bayram'), findsOneWidget);
    expect(find.text('Konstitutsiya kuni'), findsOneWidget);
  });

  testWidgets('holat yuklanmasa — xato va «Qayta urinish»', (tester) async {
    final server = manageServer()..on('GET', overviewPath, () => FakeServer.error(500, 'INTERNAL'));
    await openManage(tester, server);
    expect(find.byKey(const Key('manage.mode.error')), findsOneWidget);

    server.on('GET', overviewPath, () => (status: 200, body: overviewJson()));
    await tapKey(tester, 'manage.mode.retry');
    expect(find.byKey(const Key('manage.mode.error')), findsNothing);
    expect(find.text('Ishlayapti'), findsOneWidget);
  });

  testWidgets("favqulodda yoqilgan: qizil tasma; «Qaytarish» — PIN yopilsa so'rov ketmaydi, PIN bilan — qaytadi", (
    tester,
  ) async {
    var active = true;
    final server = manageServer()
      ..on('GET', overviewPath, () => (status: 200, body: overviewJson(emergency: active)))
      ..on('POST', emergencyOffPath, () {
        active = false;
        return (status: 200, body: emergencyJson());
      });
    await openManage(tester, server);

    expect(find.byKey(const Key('emergency.band')), findsOneWidget);
    expect(find.text('Favqulodda: telefonlar ochiq'), findsOneWidget);
    expect(find.textContaining('Evakuatsiya'), findsOneWidget);
    expect(find.byKey(const Key('manage.emergency')), findsNothing);

    await tapKey(tester, 'emergency.restore');
    expect(pinPrompt, findsOneWidget);
    await tester.tap(find.byKey(const Key('pinConfirm.close')));
    await settle(tester);
    expect(server.count('POST', emergencyOffPath), 0);
    expect(find.byKey(const Key('emergency.band')), findsOneWidget);
    expect(find.byKey(const Key('emergency.restore.error')), findsNothing);

    await tapKey(tester, 'emergency.restore');
    await enterPin(tester, testPin);
    await settle(tester);
    expect(server.count('POST', emergencyOffPath), 1);
    expect(server.last('POST', emergencyOffPath)?.headers['X-Step-Up'], isNotNull);
    expect(find.byKey(const Key('emergency.band')), findsNothing);
    expect(find.text('Ishlayapti'), findsOneWidget);
  });

  testWidgets('«Qaytarish» rad etilsa (403) — sababi tasmada, tasma qoladi', (tester) async {
    final server = manageServer(emergency: true)
      ..on('POST', emergencyOffPath, () => FakeServer.error(403, 'FORBIDDEN'));
    await openManage(tester, server);

    await tapKey(tester, 'emergency.restore');
    await enterPin(tester, testPin);
    await settle(tester);
    expect(find.byKey(const Key('emergency.restore.error')), findsOneWidget);
    expect(find.text("Bu amal uchun huquqingiz yo'q."), findsOneWidget);
    expect(find.byKey(const Key('emergency.band')), findsOneWidget);
  });

  testWidgets('«Maktab»: tez amallar va «Diqqat»dagi favqulodda — «Favqulodda» sahifasiga', (tester) async {
    final server = manageServer();
    await pumpLeaderApp(tester, server);

    const actions = ['announce', 'emergency', 'card', 'search'];
    for (final action in actions) {
      expect(find.byKey(Key('school.quick.$action'), skipOffstage: false), findsOneWidget, reason: action);
    }
    // Yozuvlar bir xil o'lchamda: «Favqulodda» boshqalaridan kichrayib qolmaydi.
    final sizes = {
      for (final action in actions)
        tester.widget<Text>(find.byKey(Key('school.quick.$action.label'), skipOffstage: false)).style?.fontSize,
    };
    expect(sizes, hasLength(1));
    await tapKey(tester, 'school.quick.emergency');
    expect(find.byType(EmergencyPage), findsOneWidget);

    await goBack(tester);
    await openTab(tester, 'Maktab');
    await tapKey(tester, 'school.attention.emergency');
    expect(find.byType(EmergencyPage), findsOneWidget);
  });

  testWidgets("ruxsatsiz rahbarda tez amallar yo'q", (tester) async {
    await pumpLeaderApp(tester, leaderServer());
    expect(find.byKey(const Key('school.quick.emergency'), skipOffstage: false), findsNothing);
  });
}
