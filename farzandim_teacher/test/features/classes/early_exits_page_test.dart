// Erta ketish (E20, TZ U32): ro'yxat tartibi, so'rov varag'i, qaror (PIN / barmoq izi bilan), rad etish sababi, 409 va
// 403 MOBILE_DATE_LIMIT, push manzili va «Bugun» plitkasi. Haqiqiy ilova (router, yadro, PIN sahifasi) soxta server bilan.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_labels.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/early_exit_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/early_exits_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/early_exit_sheet.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_confirm_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import '../attendance/support.dart';
import 'requests_support.dart';
import 'support.dart';

final Finder _prompt = find.byType(PinConfirmPage, skipOffstage: false);

Finder _in(String section, String item) =>
    find.descendant(of: find.byKey(Key(section)), matching: find.byKey(Key(item)));

Finder _inSheet(String text) => find.descendant(of: find.byType(EarlyExitSheet), matching: find.text(text));

double _top(WidgetTester tester, String key) => tester.getTopLeft(find.byKey(Key(key))).dy;

void main() {
  late RecordingServer server;

  setUp(() {
    server = requestsServer()
      ..on('POST', exitDecisionPath('e1'), () => (status: 200, body: earlyExitDecisionJson('e1', status: 'APPROVED')));
  });

  Future<void> openList(WidgetTester tester) async {
    await pumpTeacherApp(tester, server);
    await goTo(tester, AppRoutes.earlyExits);
  }

  Future<void> openSheet(WidgetTester tester, String id) async {
    await tester.tap(find.byKey(Key('exits.item.$id')));
    await tester.pumpAndSettle();
  }

  group("yo'nalish", () {
    testWidgets('/classes/early-exits — E20 ekrani (`:classId` sinf sahifasi uni yutib yubormaydi)', (tester) async {
      await openList(tester);

      expect(find.byType(EarlyExitsPage), findsOneWidget);
      expect(find.byType(ClassPage), findsNothing);
      expect(server.count('GET', todayPath('early-exits')), 0);
    });

    test("yordamchilar id'ni kodlaydi", () {
      expect(AppRoutes.earlyExit('e1'), '/classes/early-exits/e1');
      expect(AppRoutes.earlyExit('a/b c'), '/classes/early-exits/a%2Fb%20c');
      expect(AppRoutes.absenceNotice('n/1'), '/classes/absence-notices/n%2F1');
    });
  });

  testWidgets("ro'yxat: kutilayotganlar yuqorida (ketish vaqti bo'yicha), hal qilinganlar pastda", (tester) async {
    await openList(tester);

    expect(find.text('Erta ketish'), findsOneWidget);
    expect(find.text(titleWithCount('Qaror kutmoqda', 2).toUpperCase()), findsOneWidget);
    expect(find.text(titleWithCount('Hal qilingan', 1).toUpperCase()), findsOneWidget);
    expect(_in('exits.pending', 'exits.item.e2'), findsOneWidget);
    expect(_in('exits.pending', 'exits.item.e1'), findsOneWidget);
    expect(_in('exits.decided', 'exits.item.e3'), findsOneWidget);
    expect(_top(tester, 'exits.item.e2'), lessThan(_top(tester, 'exits.item.e1')));
    expect(_top(tester, 'exits.item.e1'), lessThan(_top(tester, 'exits.item.e3')));
    // Belgida ketish vaqti, izohda qolgani: 08:33 → 09:10 — 37 daqiqa (shoshilinch), 12:00 — 3 soat 27 daqiqa.
    expect(find.text('09:10'), findsOneWidget);
    expect(find.text('12:00'), findsOneWidget);
    expect(find.text('6-B · 37 daq qoldi'), findsOneWidget);
    expect(find.text('6-B · 3 soat 27 daq qoldi'), findsOneWidget);
    expect(find.text('6-B · ketish 10:30'), findsOneWidget);
    expect(find.text('Tasdiqlandi'), findsOneWidget);
  });

  testWidgets("so'rov yo'q — bo'sh holat; yuklab bo'lmadi — xato va «Qayta urinish»", (tester) async {
    var fail = true;
    server.on('GET', earlyExits, () => fail ? FakeServer.error(500, 'INTERNAL') : (status: 200, body: <Object?>[]));
    await openList(tester);

    expect(find.byKey(const Key('exits.error')), findsOneWidget);

    fail = false;
    await tester.tap(find.byKey(const Key('exits.retry')));
    await settleRequests(tester);

    expect(find.byKey(const Key('exits.error')), findsNothing);
    expect(find.byKey(const Key('exits.empty')), findsOneWidget);
  });

  testWidgets('varaq: ism, ketish vaqti, kim olib ketadi, sabab; tugmalar', (tester) async {
    await openList(tester);
    await openSheet(tester, 'e1');

    expect(find.byKey(const Key('exit.name')), findsOneWidget);
    expect(find.text('Karimov Aziz'), findsWidgets);
    expect(_inSheet('12:00'), findsOneWidget);
    expect(find.text('Karimov Akmal · otasi'), findsOneWidget);
    expect(find.text('Shifokor qabuli'), findsOneWidget);
    expect(find.byKey(const Key('exit.approve')), findsOneWidget);
    expect(find.byKey(const Key('exit.reject')), findsOneWidget);
  });

  testWidgets("tasdiqlash — PIN oynasi, so'ng `approve + confirm` X-Step-Up imzosi bilan; varaq yopiladi", (
    tester,
  ) async {
    await openList(tester);
    await openSheet(tester, 'e1');

    await tester.tap(find.byKey(const Key('exit.approve')));
    await settleRequests(tester);
    expect(_prompt, findsOneWidget);
    expect(find.text('Erta ketish qarorini PIN kod bilan tasdiqlang'), findsOneWidget);
    expect(server.count('POST', exitDecisionPath('e1')), 0);

    await enterPin(tester, testPin);
    await settleRequests(tester);

    expect(server.lastBody('POST', exitDecisionPath('e1')), {'approve': true, 'confirm': true});
    expect(server.last('POST', exitDecisionPath('e1'))!.headers['X-Step-Up'], isA<String>());
    expect(_prompt, findsNothing);
    expect(find.byKey(const Key('exit.name')), findsNothing);
    expect(find.text('Tasdiqlandi: Karimov Aziz'), findsOneWidget);
    expect(_in('exits.decided', 'exits.item.e1'), findsOneWidget);
    expect(find.text(titleWithCount('Qaror kutmoqda', 1).toUpperCase()), findsOneWidget);
  });

  testWidgets("PIN oynasi yopildi — so'rov ketmaydi, xato ko'rsatilmaydi, varaq ochiq qoladi", (tester) async {
    await openList(tester);
    await openSheet(tester, 'e1');

    await tester.tap(find.byKey(const Key('exit.approve')));
    await settleRequests(tester);
    await tester.tap(find.byKey(const Key('pinConfirm.close')));
    await settleRequests(tester);

    expect(server.count('POST', exitDecisionPath('e1')), 0);
    expect(_prompt, findsNothing);
    expect(find.byKey(const Key('exit.notice')), findsNothing);
    expect(find.byType(SnackBar), findsNothing);
    expect(find.byKey(const Key('exit.approve')), findsOneWidget);
    expect(_in('exits.pending', 'exits.item.e1'), findsOneWidget);
  });

  testWidgets('rad etish — sabab tanlanmaguncha yuborilmaydi; `confirm: true` va `rejectReason` bilan ketadi', (
    tester,
  ) async {
    server.on(
      'POST',
      exitDecisionPath('e1'),
      () => (status: 200, body: earlyExitDecisionJson('e1', status: 'REJECTED', rejectReason: 'CALL_SCHOOL')),
    );
    await openList(tester);
    await openSheet(tester, 'e1');

    await tester.tap(find.byKey(const Key('exit.reject')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('exit.reason.pickupUnverified')), findsOneWidget);
    expect(find.byKey(const Key('exit.reason.timeUnsuitable')), findsOneWidget);

    await tester.tap(find.byKey(const Key('exit.rejectSend')));
    await settleRequests(tester);
    expect(_prompt, findsNothing);
    expect(server.count('POST', exitDecisionPath('e1')), 0);

    await tester.tap(find.byKey(const Key('exit.reason.callSchool')));
    await tester.pumpAndSettle();
    expect(find.textContaining("Iltimos, sinf rahbari bilan bog'laning."), findsWidgets);
    await tester.tap(find.byKey(const Key('exit.rejectSend')));
    await settleRequests(tester);
    await enterPin(tester, testPin);
    await settleRequests(tester);

    expect(server.lastBody('POST', exitDecisionPath('e1')), {
      'approve': false,
      'confirm': true,
      'rejectReason': 'CALL_SCHOOL',
    });
    expect(find.text('Rad etildi: Karimov Aziz'), findsOneWidget);
  });

  testWidgets("panelda hal qilingan (409) — xato emas: varaq joriy holatni ko'rsatadi", (tester) async {
    await openList(tester);
    server
      ..on('GET', earlyExits, () => (status: 200, body: exitsBody(e1Approved: true)))
      ..on('POST', exitDecisionPath('e1'), () => alreadyHandled('APPROVED'));
    await openSheet(tester, 'e1');

    await tester.tap(find.byKey(const Key('exit.approve')));
    await settleRequests(tester);
    await enterPin(tester, testPin);
    await settleRequests(tester);

    expect(find.byKey(const Key('exit.notice')), findsOneWidget);
    expect(find.text(earlyExitStaleText), findsOneWidget);
    expect(find.byKey(const Key('exit.decision')), findsOneWidget);
    expect(find.textContaining('Rahimov Bobur'), findsOneWidget);
    expect(find.byKey(const Key('exit.approve')), findsNothing);
    expect(find.byKey(const Key('exit.close')), findsOneWidget);

    await tester.tap(find.byKey(const Key('exit.close')));
    await tester.pumpAndSettle();
    expect(_in('exits.decided', 'exits.item.e1'), findsOneWidget);
  });

  testWidgets("bugungi emas (403 MOBILE_DATE_LIMIT) — panelga yo'naltiruvchi matn, faqat «Yopish»", (tester) async {
    server.on(
      'POST',
      exitDecisionPath('e1'),
      () => (status: 403, body: {'statusCode': 403, 'code': 'FORBIDDEN', 'message': 'MOBILE_DATE_LIMIT'}),
    );
    await openList(tester);
    await openSheet(tester, 'e1');

    await tester.tap(find.byKey(const Key('exit.approve')));
    await settleRequests(tester);
    await enterPin(tester, testPin);
    await settleRequests(tester);

    expect(find.text(earlyExitOutsideText), findsOneWidget);
    expect(find.byKey(const Key('exit.approve')), findsNothing);
    expect(find.byKey(const Key('exit.reject')), findsNothing);
    expect(find.byKey(const Key('exit.close')), findsOneWidget);
  });

  group('kirish nuqtalari', () {
    testWidgets("push (`/classes/early-exits/:id`) — ro'yxat va shu so'rov varag'i ochiq", (tester) async {
      await pumpTeacherApp(tester, server);
      await goTo(tester, AppRoutes.earlyExit('e2'));

      expect(find.byType(EarlyExitsPage), findsOneWidget);
      expect(find.byKey(const Key('exit.name')), findsOneWidget);
      expect(find.text('Yusupova Sarvinoz'), findsWidgets);
      expect(_inSheet('09:10'), findsOneWidget);
    });

    testWidgets("push'dagi so'rov ro'yxatda yo'q — ro'yxat va xabar", (tester) async {
      await pumpTeacherApp(tester, server);
      await goTo(tester, AppRoutes.earlyExit('e-old'));

      expect(find.byType(EarlyExitsPage), findsOneWidget);
      expect(find.byKey(const Key('exit.name')), findsNothing);
      expect(find.text(earlyExitMissingText), findsOneWidget);
    });

    testWidgets("«Bugun» navbatidagi «Erta ketish» plitkasi — E20 ro'yxati", (tester) async {
      final today = FakeServer.today();
      server.on(
        'GET',
        '/school/me/today',
        () => (
          status: 200,
          body: {
            ...today,
            'queue': {'unreadThreads': 0, 'toReview': 0, 'earlyExitsToDecide': 2},
          },
        ),
      );
      await pumpTeacherApp(tester, server);
      expect(find.byType(HomePage), findsOneWidget);

      await tester.tap(find.byKey(const Key('home.queue.exits')));
      await tester.pumpAndSettle();
      await settleRequests(tester);

      expect(find.byType(EarlyExitsPage), findsOneWidget);
      expect(find.byType(ClassPage), findsNothing);
      expect(_in('exits.pending', 'exits.item.e2'), findsOneWidget);

      await tester.tap(backButton);
      await tester.pumpAndSettle();
      expect(find.byType(EarlyExitsPage), findsNothing);
    });
  });
}
