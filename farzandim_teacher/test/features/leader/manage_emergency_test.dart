// «Favqulodda» (D11): 3 soniya bosib turish (qisqa bosish — hech narsa), sabab bir bosishda, «Boshqa» — izoh bilan;
// `Idempotency-Key`: javobi yo'qolgan yoqish o'sha kalit bilan qayta, server saqlaydigan xatodan keyin — yangi kalit.
// Yoqilgach — qizil tasma va ota-onalarga e'lon taklifi.

import 'package:farzandim_teacher/features/leader/presentation/announce_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/emergency_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import 'manage_support.dart';
import 'support.dart';

final Finder _hold = find.byKey(const Key('emergency.hold'));

/// Server: yoqilgunga qadar — o'chiq holat; muvaffaqiyatli yoqishdan keyin — yoqilgan. [replies] — POST javoblari.
RecordingServer _server({List<Reply? Function()>? replies}) {
  var active = false;
  final server = manageServer()..on('GET', overviewPath, () => (status: 200, body: overviewJson(emergency: active)));
  final sequence = replies ?? [() => (status: 200, body: emergencyJson(active: true))];
  replySequence(server, 'POST', emergencyOnPath, [
    for (final reply in sequence)
      () {
        final value = reply();
        if (value?.status == 200) active = true;
        return value;
      },
  ]);
  return server;
}

Future<void> _openEmergency(WidgetTester tester, RecordingServer server) async {
  await openManage(tester, server);
  await tapKey(tester, 'manage.emergency');
  expect(find.byType(EmergencyPage), findsOneWidget);
}

/// Tugmani [duration] bosib turib, qo'yib yuboradi.
Future<void> _press(WidgetTester tester, Duration duration) async {
  final gesture = await tester.startGesture(tester.getCenter(_hold));
  await tester.pump();
  await tester.pump(duration);
  await gesture.up();
  await settle(tester);
}

const _fullHold = Duration(milliseconds: 3100);

void main() {
  testWidgets("qisqa bosish hech narsa qilmaydi; 3 soniya — butun maktab bo'yicha yoqiladi, PIN so'ralmaydi", (
    tester,
  ) async {
    final server = _server();
    await _openEmergency(tester, server);

    expect(find.byKey(const Key('emergency.reason.evacuation')), findsOneWidget);
    expect(find.text('630 telefon ochiladi'), findsOneWidget);

    await tester.tap(_hold);
    await settle(tester);
    await _press(tester, const Duration(seconds: 2));
    expect(server.count('POST', emergencyOnPath), 0);

    await _press(tester, _fullHold);
    expect(pinPrompt, findsNothing);
    expect(server.count('POST', emergencyOnPath), 1);
    expect(server.lastBody('POST', emergencyOnPath), {'scope': 'SCHOOL', 'reason': 'Evakuatsiya'});
    expect(server.last('POST', emergencyOnPath)?.headers['X-Step-Up'], isNull);
    expect(postKeys(server, emergencyOnPath).single, matches(RegExp(r'^[A-Za-z0-9_-]{8,64}$')));

    expect(find.byKey(const Key('emergency.band')), findsOneWidget);
    expect(_hold, findsNothing);
    await tapKey(tester, 'emergency.announce');
    expect(find.byType(AnnouncePage), findsOneWidget);
  });

  testWidgets('barmoq siljisa — bekor; boshqa sabab — bir bosishda', (tester) async {
    final server = _server();
    await _openEmergency(tester, server);

    final gesture = await tester.startGesture(tester.getCenter(_hold));
    await tester.pump(const Duration(seconds: 1));
    await gesture.moveBy(const Offset(0, -60));
    await tester.pump(const Duration(seconds: 3));
    await gesture.up();
    await settle(tester);
    expect(server.count('POST', emergencyOnPath), 0);

    await tapKey(tester, 'emergency.reason.earthquake');
    await _press(tester, _fullHold);
    expect(server.lastBody('POST', emergencyOnPath), {'scope': 'SCHOOL', 'reason': 'Zilzila'});
  });

  testWidgets("«Boshqa» — izohsiz yuborilmaydi, izoh sabab bo'lib ketadi", (tester) async {
    final server = _server();
    await _openEmergency(tester, server);

    await tapKey(tester, 'emergency.reason.other');
    await _press(tester, _fullHold);
    expect(server.count('POST', emergencyOnPath), 0);
    expect(find.text('Sababni qisqa yozing'), findsOneWidget);

    await tester.enterText(
      find.descendant(of: find.byKey(const Key('emergency.note')), matching: find.byType(EditableText)),
      '  Suv quvuri yorildi ',
    );
    await tester.pump();
    await _press(tester, _fullHold);
    expect(server.lastBody('POST', emergencyOnPath), {'scope': 'SCHOOL', 'reason': 'Suv quvuri yorildi'});
  });

  testWidgets("javob kelmadi — ogohlantirish; qayta bosib turish o'sha kalit bilan", (tester) async {
    final server = _server(replies: [() => null, () => (status: 200, body: emergencyJson(active: true))]);
    await _openEmergency(tester, server);

    await _press(tester, _fullHold);
    expect(find.byKey(const Key('emergency.error')), findsOneWidget);
    expect(find.textContaining("yoqilgan bo'lishi mumkin"), findsOneWidget);

    await _press(tester, _fullHold);
    final keys = postKeys(server, emergencyOnPath);
    expect(keys, hasLength(2));
    expect(keys.last, keys.first);
    expect(find.byKey(const Key('emergency.band')), findsOneWidget);
  });

  testWidgets("server saqlaydigan xato (400) — keyingi urinish yangi kalit bilan; sabab o'zgarsa ham yangi", (
    tester,
  ) async {
    final server = _server(
      replies: [
        () => (status: 400, body: {'statusCode': 400, 'code': 'VALIDATION', 'message': 'reason: required'}),
        () => (status: 503, body: {'statusCode': 503}),
        () => (status: 503, body: {'statusCode': 503}),
      ],
    );
    await _openEmergency(tester, server);

    await _press(tester, _fullHold);
    expect(find.byKey(const Key('emergency.error')), findsOneWidget);
    await _press(tester, _fullHold);
    await _press(tester, _fullHold);
    await tapKey(tester, 'emergency.reason.earthquake');
    await _press(tester, _fullHold);

    final keys = postKeys(server, emergencyOnPath);
    expect(keys, hasLength(4));
    expect(keys[1], isNot(keys[0]), reason: '400 — yangi kalit');
    expect(keys[2], keys[1], reason: "5xx — o'sha kalit");
    expect(keys[3], isNot(keys[2]), reason: "sabab o'zgardi");
  });

  testWidgets("allaqachon yoqilgan (409) — holat yangilanadi, qizil tasma ko'rinadi", (tester) async {
    var active = false;
    final server = manageServer()
      ..on('GET', overviewPath, () => (status: 200, body: overviewJson(emergency: active)))
      ..on('POST', emergencyOnPath, () {
        active = true;
        return (
          status: 409,
          body: {
            'statusCode': 409,
            'code': 'CONFLICT',
            'message': 'scope: schoolMode.validation.emergencySchoolActive',
          },
        );
      });
    await _openEmergency(tester, server);

    await _press(tester, _fullHold);
    expect(find.byKey(const Key('emergency.band')), findsOneWidget);
  });
}
