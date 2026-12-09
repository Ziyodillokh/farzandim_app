// Davomat ekrani (E18): optimistik belgilash, 409 STATUS_CHANGED, sababli tuzatish, telefon muddatidan tashqari,
// faqat ko'rish huquqi, xato va qayta urinish — haqiqiy ilova soxta server bilan.

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import 'support.dart';

Finder _in(String key, Finder finder) => find.descendant(of: find.byKey(Key(key)), matching: finder);

Finder _textIn(String key, String text) => _in(key, find.text(text));

/// Kalitlari `mark.` bilan boshlanadigan tugmalar.
final Finder _markButtons = find.byWidgetPredicate(
  (widget) => widget.key is ValueKey<String> && (widget.key! as ValueKey<String>).value.startsWith('mark.'),
);

const Map<String, Object?> _mobileDateLimit = {'statusCode': 403, 'code': 'FORBIDDEN', 'message': 'MOBILE_DATE_LIMIT'};

Future<void> _tapKey(WidgetTester tester, String key) async {
  final finder = find.byKey(Key(key));
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
}

/// Tuzatish varag'ini ochadi: [studentId] qatori → yangi holat → sabab.
Future<void> _openCorrection(WidgetTester tester, String studentId, {required String status, String? reason}) async {
  await _tapKey(tester, 'attendance.student.$studentId');
  await tester.pumpAndSettle();
  await _tapKey(tester, 'correction.$status');
  await tester.pumpAndSettle();
  if (reason != null) await tester.enterText(_in('correction.reason', find.byType(TextField)), reason);
}

Future<void> _save(WidgetTester tester) async {
  await _tapKey(tester, 'correction.save');
  await settleRequests(tester);
}

void main() {
  late RecordingServer server;

  setUp(() => server = classesServer());

  testWidgets("belgilash optimistik: qator darhol «Keldi»ga o'tadi, «Saqlanmoqda…», javobdan keyin — yozuv", (
    tester,
  ) async {
    final reply = Completer<Reply>();
    server.on('POST', markPath, () => reply.future);
    await pumpTeacherApp(tester, server);
    await openAttendance(tester);

    expect(_textIn('attendance.waiting', 'Aliyev Ali'), findsOneWidget);
    await _tapKey(tester, 'mark.s1.present');
    await tester.pump();

    expect(find.byKey(const Key('attendance.waiting')), findsNothing);
    expect(_in('attendance.group.Keldi', find.text('Aliyev Ali')), findsOneWidget);
    expect(_textIn('attendance.student.s1', 'Saqlanmoqda…'), findsOneWidget);
    expect(_textIn('attendance.counts', '2 keldi'), findsOneWidget);
    expect(_textIn('attendance.counts', '1 kutilmoqda'), findsNothing);

    reply.complete((status: 200, body: recordJson('s1', source: 'MANUAL', inAt: '08:33')));
    await settleRequests(tester);

    expect(_textIn('attendance.student.s1', "Kirdi 08:33 · qo'lda"), findsOneWidget);
    expect(_textIn('attendance.student.s1', 'Keldi'), findsOneWidget);
    expect(server.lastBody('POST', markPath), {'studentId': 's1', 'status': 'PRESENT', 'expectedStatus': null});
    expect(find.byType(SnackBar), findsNothing);
  });

  testWidgets('409 STATUS_CHANGED: oraliqda karta tegildi — server yozuvi va «Yangilandi» xabari', (tester) async {
    server.on(
      'POST',
      markPath,
      () => (
        status: 409,
        body: {'statusCode': 409, 'code': 'CONFLICT', 'message': 'STATUS_CHANGED', 'current': recordJson('s1')},
      ),
    );
    await pumpTeacherApp(tester, server);
    await openAttendance(tester);

    await _tapKey(tester, 'mark.s1.absent');
    await settleRequests(tester);

    expect(find.byKey(const Key('attendance.group.Kelmadi')), findsNothing);
    expect(_in('attendance.group.Keldi', find.text('Aliyev Ali')), findsOneWidget);
    expect(_textIn('attendance.student.s1', 'Kirdi 07:48'), findsOneWidget);
    expect(find.text("Yangilandi: Aliyev Ali — «Keldi» (eshikdan). Kerak bo'lsa qayta belgilang."), findsOneWidget);
  });

  testWidgets('belgilash xatosi — qator «Kutilmoqda»ga qaytadi va xabar', (tester) async {
    server.on('POST', markPath, () => FakeServer.error(500, 'INTERNAL'));
    await pumpTeacherApp(tester, server);
    await openAttendance(tester);

    await _tapKey(tester, 'mark.s1.absent');
    await settleRequests(tester);

    expect(_textIn('attendance.waiting', 'Aliyev Ali'), findsOneWidget);
    expect(find.byKey(const Key('mark.s1.absent')), findsOneWidget);
    expect(find.byKey(const Key('attendance.group.Kelmadi')), findsNothing);
    expect(find.byType(SnackBar), findsOneWidget);
  });

  testWidgets('tuzatish: sababsiz yuborilmaydi; sabab bilan — `expectedStatus` himoyasi va yangi holat', (
    tester,
  ) async {
    server.on('POST', markPath, () => (status: 200, body: recordJson('s2', status: 'LATE', source: 'MANUAL')));
    await pumpTeacherApp(tester, server);
    await openAttendance(tester);

    await _openCorrection(tester, 's2', status: 'late');
    expect(_textIn('correction.name', 'Boboyeva Malika'), findsOneWidget);
    expect(find.text('Hozir: Keldi · Kirdi 07:48'), findsOneWidget);

    await _save(tester);
    expect(find.text('Sababni yozing.'), findsOneWidget);
    expect(server.count('POST', markPath), 0);

    await tester.enterText(_in('correction.reason', find.byType(TextField)), '  Avtobus kechikdi  ');
    await tester.pump();
    expect(find.text('Sababni yozing.'), findsNothing);
    await _save(tester);

    expect(find.byKey(const Key('correction.name')), findsNothing, reason: 'varaq yopildi');
    expect(server.lastBody('POST', markPath), {
      'studentId': 's2',
      'status': 'LATE',
      'expectedStatus': 'PRESENT',
      'reason': 'Avtobus kechikdi',
    });
    expect(_textIn('attendance.student.s2', 'Kechikdi'), findsOneWidget);
  });

  testWidgets('bekor qilish — hech narsa yuborilmaydi; hozirgi holat tugmasi tanlanmaydi', (tester) async {
    await pumpTeacherApp(tester, server);
    await openAttendance(tester);

    await _tapKey(tester, 'attendance.student.s2');
    await tester.pumpAndSettle();
    await _tapKey(tester, 'correction.present');
    await tester.pumpAndSettle();
    expect(
      tester.widget<GButton>(find.byKey(const Key('correction.save'))).onPressed,
      isNull,
      reason: "«Keldi» — hozirgi holat, tanlab bo'lmaydi",
    );

    await _tapKey(tester, 'correction.close');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('correction.name')), findsNothing);
    expect(server.count('POST', markPath), 0);
  });

  group("ro'yxat o'tgan kunniki (ilova kechadan ochiq)", () {
    testWidgets("yangi belgi yo'q; tuzatish o'sha kunga — telefon muddatidan tashqari bo'lsa panelga", (tester) async {
      server.on('POST', correctionsPath, () => (status: 403, body: _mobileDateLimit));
      await pumpTeacherApp(tester, server, now: () => DateTime.utc(2026, 12, 15, 4));
      await openAttendance(tester);

      expect(find.byKey(const Key('attendance.stale')), findsOneWidget);
      expect(_markButtons, findsNothing);
      expect(find.text('09.12.2026'), findsOneWidget, reason: 'tepadagi sana belgisi');

      await _openCorrection(tester, 's2', status: 'absent', reason: 'Kasal edi');
      expect(find.text('Hozir: Keldi · 09.12.2026'), findsOneWidget);
      await _save(tester);

      expect(find.byKey(const Key('correction.outside')), findsOneWidget);
      expect(find.byKey(const Key('correction.save')), findsNothing);
      expect(_textIn('correction.close', 'Yopish'), findsOneWidget);
      expect(server.lastBody('POST', correctionsPath), {
        'studentId': 's2',
        'date': '2026-12-09',
        'status': 'ABSENT',
        'reason': 'Kasal edi',
      });
      expect(server.count('POST', markPath), 0, reason: '/mark bugunga yozardi');
    });

    testWidgets("muddat ichida — «Tuzatildi» xabari va ro'yxat yangilanadi", (tester) async {
      server.on('POST', correctionsPath, () => (status: 200, body: recordJson('s1', status: 'EXCUSED')));
      await pumpTeacherApp(tester, server, now: () => DateTime.utc(2026, 12, 10, 4));
      await openAttendance(tester);
      final loads = server.count('GET', todayPath('c-6b'));

      await _openCorrection(tester, 's1', status: 'excused', reason: 'Ariza bor edi');
      expect(find.text('Hozir: Kutilmoqda · 09.12.2026'), findsOneWidget);
      await _save(tester);

      expect(find.byKey(const Key('correction.name')), findsNothing);
      expect(find.text('Tuzatildi: Aliyev Ali, 09.12.2026 — «Sababli».'), findsOneWidget);
      expect(server.count('GET', todayPath('c-6b')), loads + 1);
    });
  });

  testWidgets("fan o'qituvchisi (7-A): faqat ko'rish — tugmalar yo'q, qator bosilmaydi", (tester) async {
    server.on(
      'GET',
      todayPath('c-7a'),
      () => (
        status: 200,
        body: classDayJson([
          rowJson('t1', 'Davronov Jasur', record: recordJson('t1')),
          rowJson('t2', 'Ergasheva Nilufar'),
        ]),
      ),
    );
    await pumpTeacherApp(tester, server);
    await openAttendance(tester, classId: 'c-7a');

    expect(find.text('7-A · davomat'), findsOneWidget);
    expect(find.byKey(const Key('attendance.viewOnly')), findsOneWidget);
    expect(_markButtons, findsNothing);
    expect(_textIn('attendance.waiting', 'Kutilmoqda'), findsOneWidget);

    await _tapKey(tester, 'attendance.student.t1');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('correction.name')), findsNothing);
  });

  testWidgets("ro'yxat yuklanmasa — xato va «Qayta urinish»", (tester) async {
    var fail = true;
    server.on(
      'GET',
      todayPath('c-6b'),
      () => fail
          ? FakeServer.error(503, 'UNAVAILABLE')
          : (status: 200, body: classDayJson([rowJson('s1', 'Aliyev Ali')])),
    );
    await pumpTeacherApp(tester, server);
    GoRouter.of(tester.element(find.text('Sinflarim'))).go(AppRoutes.classAttendance('c-6b'));
    await tester.pumpAndSettle();
    await settleRequests(tester);

    expect(find.byKey(const Key('attendance.error')), findsOneWidget);

    fail = false;
    await _tapKey(tester, 'attendance.retry');
    await settleRequests(tester);
    expect(find.byKey(const Key('attendance.error')), findsNothing);
    expect(find.byKey(const Key('mark.s1.present')), findsOneWidget);
  });
}
