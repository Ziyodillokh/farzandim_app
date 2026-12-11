// «Istisnolar · N» (D10): faol istisnolar ro'yxati (kim, sinf, qachongacha, nega, kim berdi) va «Bekor qilish» — PIN
// bilan, har istisno uchun o'z `Idempotency-Key`i: javobi yo'qolsa — o'sha kalit, 409 / 404 — yangi kalit va ro'yxat
// yangilanadi; PIN oynasi yopilsa — so'rov ketmaydi.

import 'package:farzandim_teacher/features/leader/domain/school_mode.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/exceptions_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/school_mode_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import '../attendance/support.dart';
import 'manage_support.dart';
import 'support.dart';

const _nb = ' ';
const _dot = '$_nb· ';

Future<void> _openExceptions(WidgetTester tester, RecordingServer server) async {
  await openManage(tester, server);
  await tapKey(tester, 'manage.mode.exceptions');
  expect(find.byType(ExceptionsPage), findsOneWidget);
}

Future<void> _pin(WidgetTester tester) async {
  expect(pinPrompt, findsOneWidget);
  await enterPin(tester, testPin);
  await settle(tester);
}

/// Bekor qilishdan keyin — faqat ikkinchisi qoladi.
RecordingServer _revokeServer(List<Reply? Function()> replies) {
  var revoked = false;
  final server = manageServer()
    ..on(
      'GET',
      exceptionsPath,
      () => (
        status: 200,
        body: revoked ? exceptionsJson([exceptionJson('ex-2', student: 'Boboyeva Malika')]) : exceptionsJson(),
      ),
    );
  replySequence(server, 'POST', revokeExceptionPath('ex-1'), [
    for (final reply in replies)
      () {
        final value = reply();
        if (value != null && (value.status == 200 || value.status == 409)) revoked = true;
        return value;
      },
  ]);
  return server;
}

const _revoked = {'id': 'ex-1', 'status': 'REVOKED'};

void main() {
  testWidgets("ro'yxat: o'quvchi, sinf va muddat, sabab, kim bergani; yangisi — panelda", (tester) async {
    await _openExceptions(tester, manageServer());

    final first = find.byKey(const Key('exceptions.item.ex-1'));
    expect(first, findsOneWidget);
    expect(find.descendant(of: first, matching: find.text('Aliyev Ali')), findsOneWidget);
    expect(find.descendant(of: first, matching: find.textContaining('6⁠-⁠B$_dot')), findsOneWidget);
    expect(find.descendant(of: first, matching: find.textContaining('14:30${_nb}gacha')), findsOneWidget);
    expect(find.descendant(of: first, matching: find.text('Shifokor qabuli')), findsOneWidget);
    expect(find.descendant(of: first, matching: find.text('Bergan: Tosheva Malika')), findsOneWidget);
    expect(find.byKey(const Key('exceptions.revoke.ex-1')), findsOneWidget);

    // Bergan noma'lum («—») — qator ko'rsatilmaydi.
    final second = find.byKey(const Key('exceptions.item.ex-2'));
    expect(find.descendant(of: second, matching: find.textContaining('Bergan')), findsNothing);
    expect(find.descendant(of: second, matching: find.text('Oilaviy sabab')), findsOneWidget);

    await scrollTo(tester, find.byKey(const Key('exceptions.panelOnly')));
    expect(find.byKey(const Key('exceptions.panelOnly')), findsOneWidget);
  });

  testWidgets("bo'sh — tushunarli yozuv; yuklanmasa — xato va «Qayta urinish»", (tester) async {
    final server = manageServer()..on('GET', exceptionsPath, () => FakeServer.error(500, 'INTERNAL'));
    await _openExceptions(tester, server);
    expect(find.byKey(const Key('exceptions.error')), findsOneWidget);

    server.on('GET', exceptionsPath, () => (status: 200, body: exceptionsJson(const [])));
    await tapKey(tester, 'exceptions.retry');
    expect(find.byKey(const Key('exceptions.empty')), findsOneWidget);
  });

  testWidgets("«schoolMode.exception» ruxsati yo'q — ro'yxat bor, «Bekor qilish» yo'q", (tester) async {
    final permissions = [...leaderPermissions('ADMIN')]..remove('schoolMode.exception');
    final server = manageServer(role: 'ADMIN')
      ..on('GET', mePath, () => (status: 200, body: manageMe(role: 'ADMIN', permissions: permissions)));
    await _openExceptions(tester, server);

    expect(find.byKey(const Key('exceptions.item.ex-1')), findsOneWidget);
    expect(find.byKey(const Key('exceptions.revoke.ex-1')), findsNothing);
  });

  testWidgets("PIN yopilsa — so'rov ketmaydi; PIN bilan — imzo va kalit, ro'yxat va School Mode yangilanadi", (
    tester,
  ) async {
    final server = _revokeServer([() => (status: 200, body: _revoked)]);
    await _openExceptions(tester, server);
    final overviewBefore = server.count('GET', overviewPath);

    await tapKey(tester, 'exceptions.revoke.ex-1');
    expect(pinPrompt, findsOneWidget);
    expect(find.text('Istisnoni bekor qilishni PIN kod bilan tasdiqlang'), findsOneWidget);
    await tester.tap(find.byKey(const Key('pinConfirm.close')));
    await settle(tester);
    expect(server.count('POST', revokeExceptionPath('ex-1')), 0);
    expect(find.byKey(const Key('exceptions.actionError')), findsNothing);

    await tapKey(tester, 'exceptions.revoke.ex-1');
    await _pin(tester);
    expect(server.count('POST', revokeExceptionPath('ex-1')), 1);
    expect(server.last('POST', revokeExceptionPath('ex-1'))?.headers['X-Step-Up'], isNotNull);
    expect(postKeys(server, revokeExceptionPath('ex-1')).single, matches(RegExp(r'^[A-Za-z0-9_-]{8,64}$')));

    expect(find.byKey(const Key('exceptions.revoked')), findsOneWidget);
    expect(find.textContaining('Aliyev Ali telefoni yana cheklanadi'), findsOneWidget);
    expect(find.byKey(const Key('exceptions.item.ex-1')), findsNothing);
    expect(find.byKey(const Key('exceptions.item.ex-2')), findsOneWidget);
    expect(server.count('GET', overviewPath), greaterThan(overviewBefore));
  });

  testWidgets("javob kelmadi — o'sha kalit; allaqachon tugagan (409) — yangi kalit, ro'yxat yangilanadi", (
    tester,
  ) async {
    final server = _revokeServer([
      () => null,
      () => FakeServer.error(409, 'CONFLICT'),
    ]);
    await _openExceptions(tester, server);

    await tapKey(tester, 'exceptions.revoke.ex-1');
    await _pin(tester);
    expect(find.byKey(const Key('exceptions.actionError')), findsOneWidget);
    expect(find.textContaining('Qayta urinsangiz, takrorlanmaydi'), findsOneWidget);
    expect(find.byKey(const Key('exceptions.item.ex-1')), findsOneWidget);

    await tapKey(tester, 'exceptions.revoke.ex-1');
    await _pin(tester);
    expect(find.text('Istisno allaqachon tugagan yoki bekor qilingan.'), findsOneWidget);
    expect(find.byKey(const Key('exceptions.item.ex-1')), findsNothing, reason: "409 — ro'yxat yangilandi");

    final keys = postKeys(server, revokeExceptionPath('ex-1'));
    expect(keys, hasLength(2));
    expect(keys[1], keys[0], reason: "javob yo'qoldi — o'sha kalit");
  });

  testWidgets('409 dan keyin shu istisnoga yana — yangi kalit', (tester) async {
    final server = manageServer();
    replySequence(server, 'POST', revokeExceptionPath('ex-1'), [
      () => FakeServer.error(409, 'CONFLICT'),
      () => (status: 200, body: _revoked),
    ]);
    await _openExceptions(tester, server);

    await tapKey(tester, 'exceptions.revoke.ex-1');
    await _pin(tester);
    expect(find.text('Istisno allaqachon tugagan yoki bekor qilingan.'), findsOneWidget);

    await tapKey(tester, 'exceptions.revoke.ex-1');
    await _pin(tester);
    final keys = postKeys(server, revokeExceptionPath('ex-1'));
    expect(keys, hasLength(2));
    expect(keys[1], isNot(keys[0]), reason: '409 — yangi kalit');
    expect(find.byKey(const Key('exceptions.revoked')), findsOneWidget);
  });

  group('matnlar', () {
    final now = DateTime.utc(2026, 12, 9, 5, 13);

    test('muddat: bugun — faqat soat, boshqa kun — sana bilan (Toshkent vaqti)', () {
      expect(exceptionUntilText(DateTime.utc(2026, 12, 9, 9, 30), now: now), '14:30${_nb}gacha');
      expect(exceptionUntilText(DateTime.utc(2026, 12, 12, 9, 30), now: now), '12-dekabr, 14:30${_nb}gacha');
      // 19:30Z — Toshkentda ertasi kun 00:30.
      expect(exceptionUntilText(DateTime.utc(2026, 12, 9, 19, 30), now: now), '10-dekabr, 00:30${_nb}gacha');
    });

    test('bekor qilish xatolari', () {
      expect(exceptionRevokeFailureText(const NetworkFailure()), contains('takrorlanmaydi'));
      expect(
        exceptionRevokeFailureText(const RequestFailure(statusCode: 404, code: 'NOT_FOUND', message: '')),
        "Istisno topilmadi — ro'yxat yangilandi.",
      );
      expect(
        exceptionRevokeFailureText(const RequestFailure(statusCode: 403, code: ApiErrorCode.forbidden, message: '')),
        "Istisnoni bekor qilishga huquqingiz yo'q.",
      );
    });

    test("server javobi: sinfsiz, sababsiz va bergan noma'lum — bo'sh satr", () {
      final exception = ModeException.fromJson(const {'id': 'ex-9', 'until': '2026-12-09T09:30:00.000Z'});
      expect(exception.studentName, '');
      expect(exception.className, '');
      expect(exception.reason, '');
      expect(exception.byName, '');
      expect(exception.until, DateTime.utc(2026, 12, 9, 9, 30));
    });
  });
}
