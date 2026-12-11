// «To'lovlar» (D16): oy holati, cheklar va oilalar; javob / yopish — PIN bilan, `Idempotency-Key` qoidasi bilan
// (tarmoq xatosidan keyin — o'sha kalit, 409 / 400 dan keyin — yangisi); PIN oynasi yopilsa — so'rov ketmaydi.
// Admin ko'radi, lekin javob bera olmaydi (tugma yo'q). Summa yo'q — server bermaydi.

import 'dart:io';
import 'dart:typed_data';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart' show monthTitle;
import 'package:farzandim_teacher/features/leader/presentation/payments_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/receipt_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import '../attendance/support.dart';
import 'announce_support.dart' show pinPage, tapVisible;
import 'manage_support.dart';
import 'support.dart';

const _keyHeader = 'Idempotency-Key';

RecordingServer _server({
  String role = 'DIRECTOR',
  List<Map<String, Object?>>? verifications,
  Reply Function()? summary,
}) {
  final items = verifications ?? [verificationJson('v1'), verificationJson('v2', guardian: 'Toshev Bekzod')];
  return leaderServer()
    ..on('GET', mePath, () => (status: 200, body: leaderMe(['LEADER'], role: role)))
    ..on('GET', paymentsSummaryPath, summary ?? () => (status: 200, body: paymentSummaryJson()))
    ..on('GET', verificationsPath, () => (status: 200, body: pageJson(items, counts: {'OPEN': items.length})))
    ..on('GET', paymentsPath, () => (status: 200, body: pageJson([familyJson('f1'), familyJson('f2', overdue: true)])));
}

/// Navbatdagi javoblar (oxirgisi takrorlanadi); `null` — tarmoq uzildi (so'rov yetdi, javob yo'qoldi).
void _replies(RecordingServer server, String path, List<Reply? Function()> replies) {
  var index = 0;
  server.on('POST', path, () {
    final reply = replies[index < replies.length ? index : replies.length - 1]();
    index++;
    if (reply == null) throw const SocketException('Connection reset by peer');
    return reply;
  });
}

List<String?> _keys(RecordingServer server, String path) => [
  for (final request in server.requests)
    if (request.method == 'POST' && request.uri.path == '/api$path') request.headers[_keyHeader] as String?,
];

Reply _answered() => (status: 200, body: verificationJson('v1', status: 'ANSWERED', answer: 'Tasdiqlandi'));

/// «Javob berish» → matn → «Javobni yuborish».
Future<void> _writeAnswer(WidgetTester tester, {String text = 'Tekshirdik, tasdiqlandi.'}) async {
  await tapVisible(tester, 'verification.v1.answerButton');
  expect(find.byKey(const Key('verification.answerSheet')), findsOneWidget);
  await tester.enterText(
    find.descendant(of: find.byKey(const Key('verification.answerText')), matching: find.byType(EditableText)),
    text,
  );
  await tester.pump();
  await tapVisible(tester, 'verification.send');
}

Future<void> _answerWithPin(WidgetTester tester) async {
  await _writeAnswer(tester);
  expect(pinPage, findsOneWidget);
  await enterPin(tester, testPin);
  await settle(tester);
}

void main() {
  testWidgets('oy holati, ochiq cheklar va oilalar — summasiz', (tester) async {
    final server = _server();
    await openManagePage(tester, server, AppRoutes.leaderPayments);

    expect(find.byType(LeaderPaymentsPage), findsOneWidget);
    expect(find.byKey(const Key('payments.summary')), findsOneWidget);
    // Holat kataklari — teng ikki ustun, karta kengligini to'ldiradi (o'ngda bo'sh joy yo'q).
    final stats = [
      for (final key in ['overdue', 'dueSoon', 'prepaid', 'paused'])
        tester.getRect(find.byKey(Key('payments.stat.$key'))),
    ];
    expect({for (final r in stats) r.width.round()}, hasLength(1));
    expect(stats[1].right, closeTo(tester.getRect(find.byKey(const Key('payments.note'))).right, 1));
    expect(stats[2].top, greaterThan(stats[0].top), reason: 'ikki ustun');
    // Oy sarlavhasi va halqa: (42 − 3) / 42 = 93% — summa va «to'ladi / qarzdor» so'zlarisiz (TZ 4.5).
    expect(
      find.descendant(of: find.byKey(const Key('payments.month')), matching: find.text(monthTitle(DateTime.now()))),
      findsOneWidget,
    );
    expect(find.byKey(const Key('payments.ring')), findsOneWidget);
    expect(find.text('93%'), findsOneWidget);
    expect(find.text('39\u00a0/\u00a042\u00a0oila muddatida'), findsOneWidget);
    expect(find.text("3\u00a0sanasi o'tgan\u00a0· eslatma 15\u2060-\u2060dekabr"), findsOneWidget);
    expect(find.bySemanticsLabel(RegExp('93 foiz oila muddatida')), findsOneWidget);
    expect(find.byKey(const Key('payments.families')), findsNothing);
    expect(find.byKey(const Key('payments.nearest')), findsNothing, reason: 'eslatma sanasi halqa yonida');
    expect(find.textContaining("to'ladi"), findsNothing);
    expect(find.textContaining('qarzdor'), findsNothing);
    expect(find.text('Cheklar\u00a0·\u00a02'), findsOneWidget);
    expect(find.byKey(const Key('verification.v1')), findsOneWidget);
    expect(find.byKey(const Key('verification.v1.answerButton')), findsOneWidget);
    expect(find.textContaining("so'm"), findsNothing, reason: 'summa server tomonidan berilmaydi');
    expect(server.queries[server.calls.lastIndexOf('GET $verificationsPath')]['status'], 'OPEN');

    await tester.tap(find.text('Oilalar'));
    await settle(tester);
    expect(find.byKey(const Key('families.list')), findsOneWidget);
    expect(find.byKey(const Key('family.f2')), findsOneWidget);

    await tapVisible(tester, 'filter.overdue');
    expect(server.queries[server.calls.lastIndexOf('GET $paymentsPath')]['filter'], 'OVERDUE');
  });

  testWidgets("jadvalda oila yo'q — halqa yo'q, oilalar soni va eng yaqin eslatma qoladi", (tester) async {
    await openManagePage(
      tester,
      _server(summary: () => (status: 200, body: paymentSummaryJson(families: 0, overdue: 0))),
      AppRoutes.leaderPayments,
    );
    expect(find.byKey(const Key('payments.ring')), findsNothing);
    expect(find.text('0%'), findsNothing);
    expect(find.text('0\u00a0oila'), findsOneWidget);
    expect(find.byKey(const Key('payments.nearest')), findsOneWidget);
    expect(find.byKey(const Key('payments.month')), findsOneWidget);
  });

  testWidgets("ochiq chek yo'q — tushunarli bo'sh holat", (tester) async {
    await openManagePage(tester, _server(verifications: []), AppRoutes.leaderPayments);
    expect(find.byKey(const Key('verifications.empty')), findsOneWidget);
  });

  testWidgets('oy holati yuklanmadi — xato va «Qayta urinish»', (tester) async {
    var fail = true;
    final server = _server(
      summary: () => fail ? FakeServer.error(503, 'UNAVAILABLE') : (status: 200, body: paymentSummaryJson()),
    );
    await openManagePage(tester, server, AppRoutes.leaderPayments);
    expect(find.byKey(const Key('payments.summary.error')), findsOneWidget);

    fail = false;
    await tapVisible(tester, 'payments.summary.retry');
    expect(find.byKey(const Key('payments.summary')), findsOneWidget);
  });

  testWidgets('cheklar yuklanmadi — xato va «Qayta urinish»', (tester) async {
    var fail = true;
    final server = _server()
      ..on(
        'GET',
        verificationsPath,
        () => fail
            ? FakeServer.error(500, 'INTERNAL')
            : (status: 200, body: pageJson([verificationJson('v1')], counts: {'OPEN': 1})),
      );
    await openManagePage(tester, server, AppRoutes.leaderPayments);
    expect(find.byKey(const Key('verifications.error')), findsOneWidget);

    fail = false;
    await tapVisible(tester, 'verifications.retry');
    expect(find.byKey(const Key('verification.v1')), findsOneWidget);
  });

  testWidgets("javob — PIN bilan; matn va kalit serverga boradi, ro'yxat yangilanadi", (tester) async {
    final server = _server();
    _replies(server, verificationPath('v1', 'answer'), [_answered]);
    await openManagePage(tester, server, AppRoutes.leaderPayments);
    final listCalls = server.count('GET', verificationsPath);

    await _answerWithPin(tester);

    expect(server.count('POST', verificationPath('v1', 'answer')), 1);
    expect(server.lastBody('POST', verificationPath('v1', 'answer')), {
      'text': 'Tekshirdik, tasdiqlandi.',
      'newDate': null,
    });
    expect(_keys(server, verificationPath('v1', 'answer')).single, matches(RegExp(r'^[A-Za-z0-9_-]{32}$')));
    expect(find.text('Javob yuborildi.'), findsOneWidget);
    expect(server.count('GET', verificationsPath), greaterThan(listCalls));
  });

  testWidgets("PIN oynasi yopildi — so'rov ketmaydi, xato ko'rsatilmaydi", (tester) async {
    final server = _server();
    _replies(server, verificationPath('v1', 'answer'), [_answered]);
    await openManagePage(tester, server, AppRoutes.leaderPayments);

    await _writeAnswer(tester);
    expect(pinPage, findsOneWidget);
    await tester.tap(find.byKey(const Key('pinConfirm.close')));
    await settle(tester);

    expect(server.count('POST', verificationPath('v1', 'answer')), 0);
    expect(find.byKey(const Key('verification.v1.error')), findsNothing);
    expect(find.byType(LeaderPaymentsPage), findsOneWidget);
  });

  testWidgets("javob kelmadi — «Qayta urinish» o'sha kalit bilan", (tester) async {
    final server = _server();
    _replies(server, verificationPath('v1', 'answer'), [() => null, _answered]);
    await openManagePage(tester, server, AppRoutes.leaderPayments);

    await _answerWithPin(tester);
    expect(find.byKey(const Key('verification.v1.error')), findsOneWidget);
    expect(find.textContaining("amal bajarilgan bo'lishi mumkin"), findsOneWidget);

    await tapVisible(tester, 'verification.v1.retry');
    expect(pinPage, findsOneWidget);
    await enterPin(tester, testPin);
    await settle(tester);

    final keys = _keys(server, verificationPath('v1', 'answer'));
    expect(keys, hasLength(2));
    expect(keys.last, keys.first, reason: "o'sha amal — o'sha kalit");
    expect(find.text('Javob yuborildi.'), findsOneWidget);
  });

  testWidgets('yopishda 409 (allaqachon yopilgan) — keyingi urinish yangi kalit bilan', (tester) async {
    final server = _server();
    final closePath = verificationPath('v1', 'close');
    _replies(server, closePath, [
      () => FakeServer.error(409, 'CONFLICT'),
      () => (status: 200, body: verificationJson('v1', status: 'CLOSED')),
    ]);
    await openManagePage(tester, server, AppRoutes.leaderPayments);

    Future<void> closeWithPin() async {
      await tapVisible(tester, 'verification.v1.close');
      await tester.tap(find.byKey(const Key('verification.closeConfirm')));
      await settle(tester);
      await enterPin(tester, testPin);
      await settle(tester);
    }

    await closeWithPin();
    expect(find.text("Bu chek allaqachon yopilgan — ro'yxat yangilandi."), findsOneWidget);
    expect(find.byKey(const Key('verification.v1.retry')), findsNothing, reason: "o'sha so'rovni takrorlash ma'nosiz");

    await closeWithPin();
    final keys = _keys(server, closePath);
    expect(keys, hasLength(2));
    expect(keys.last, isNot(keys.first));
  });

  testWidgets('javobda 400 — keyingi urinish yangi kalit bilan', (tester) async {
    final server = _server();
    _replies(server, verificationPath('v1', 'answer'), [
      () => (status: 400, body: {'statusCode': 400, 'code': 'VALIDATION', 'message': 'text'}),
      _answered,
    ]);
    await openManagePage(tester, server, AppRoutes.leaderPayments);

    await _answerWithPin(tester);
    expect(find.byKey(const Key('verification.v1.error')), findsOneWidget);
    await _answerWithPin(tester);

    final keys = _keys(server, verificationPath('v1', 'answer'));
    expect(keys, hasLength(2));
    expect(keys.last, isNot(keys.first));
  });

  testWidgets("admin ko'radi, lekin javob bera olmaydi", (tester) async {
    await openManagePage(tester, _server(role: 'ADMIN'), AppRoutes.leaderPayments);
    expect(find.byKey(const Key('verification.v1')), findsOneWidget);
    expect(find.byKey(const Key('payments.directorOnly')), findsOneWidget);
    expect(find.byKey(const Key('verification.v1.answerButton')), findsNothing);
    expect(find.byKey(const Key('verification.v1.close')), findsNothing);
  });

  testWidgets('chek rasmi backend orqali yuklanadi; xato — «Qayta urinish»', (tester) async {
    var fail = true;
    final server = _server()
      ..on(
        'GET',
        verificationPath('v1', 'receipt'),
        () => fail
            ? FakeServer.error(403, 'MOBILE_LEADER_ONLY')
            : (status: 200, body: Uint8List.fromList(List<int>.generate(64, (index) => index))),
      );
    await openManagePage(tester, server, AppRoutes.leaderPayments);

    await tapVisible(tester, 'verification.v1.receipt');
    expect(find.byType(ReceiptPage), findsOneWidget);
    expect(find.byKey(const Key('receipt.error')), findsOneWidget);

    fail = false;
    await tapVisible(tester, 'receipt.retry');
    expect(server.count('GET', verificationPath('v1', 'receipt')), 2);
    expect(find.byKey(const Key('receipt.image')), findsOneWidget);
  });
}
