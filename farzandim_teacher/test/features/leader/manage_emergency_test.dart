// «Favqulodda» (D11): 3 soniya bosib turish (qisqa bosish — hech narsa), sabab bir bosishda, «Boshqa» — izoh bilan;
// `Idempotency-Key`: javobi yo'qolgan yoqish o'sha kalit bilan qayta, server saqlaydigan xatodan keyin — yangi kalit.
// Yoqilgach — qizil tasma va ota-onalarga e'lon taklifi. «Ota-onalarga xabar» — sukut bo'yicha o'chiq; yoqilsa —
// tahrirlanadigan «Bolalar xavfsiz joyda» favqulodda so'rovi bilan birga ketadi (natijasi tasma ostida).

import 'package:farzandim_teacher/features/leader/domain/school_mode.dart';
import 'package:farzandim_teacher/features/leader/presentation/announce_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/emergency_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/school_mode_texts.dart';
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

final Finder _parentField = find.descendant(
  of: find.byKey(const Key('emergency.parentText')),
  matching: find.byType(EditableText),
);

/// Yoqilgan holat + ota-onalarga xabar natijasi.
Reply _activeWithParents({String status = 'SENT', int recipients = 412}) => (
  status: 200,
  body: {
    ...emergencyJson(active: true),
    'parentMessage': {'status': status, 'announcementId': status == 'SENT' ? 'an-1' : null, 'recipients': recipients},
  },
);

Future<void> _switchParents(WidgetTester tester) async {
  await tapKey(tester, 'emergency.parents.switch');
  await scrollTo(tester, _hold);
}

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

  group('ota-onalarga xabar (D11)', () {
    testWidgets("sukut — o'chiq: so'rovda xabar yo'q, tasma ostida e'lon taklifi", (tester) async {
      final server = _server();
      await _openEmergency(tester, server);

      expect(find.byKey(const Key('emergency.parents')), findsOneWidget);
      expect(find.text('Ixtiyoriy'), findsOneWidget);
      expect(find.byKey(const Key('emergency.parentText')), findsNothing);

      await _press(tester, _fullHold);
      expect(server.lastBody('POST', emergencyOnPath), {'scope': 'SCHOOL', 'reason': 'Evakuatsiya'});
      expect(find.byKey(const Key('emergency.parentsHint')), findsOneWidget);
      expect(find.byKey(const Key('emergency.parentResult')), findsNothing);
      expect(find.byKey(const Key('emergency.announce')), findsOneWidget);
    });

    testWidgets('yoqilsa — «Bolalar xavfsiz joyda» ketadi; natija: nechta vasiyga yuborildi', (tester) async {
      final server = _server(replies: [_activeWithParents]);
      await _openEmergency(tester, server);

      await _switchParents(tester);
      expect(find.text('Yoqilgach darhol yuboriladi'), findsOneWidget);
      expect(tester.widget<EditableText>(_parentField).controller.text, 'Bolalar xavfsiz joyda');

      await _press(tester, _fullHold);
      expect(pinPrompt, findsNothing);
      expect(server.lastBody('POST', emergencyOnPath), {
        'scope': 'SCHOOL',
        'reason': 'Evakuatsiya',
        'parentMessage': 'Bolalar xavfsiz joyda',
      });
      expect(find.byKey(const Key('emergency.band')), findsOneWidget);
      expect(find.byKey(const Key('emergency.parentResult')), findsOneWidget);
      expect(find.text('Ota-onalarga xabar yuborildi · 412 vasiy'), findsOneWidget);
      // «Ota-onalarga e'lon» tugmasi qoladi.
      expect(find.byKey(const Key('emergency.announce')), findsOneWidget);
    });

    testWidgets("matn bo'sh — yuborilmaydi, xato ko'rinadi; tahrirlangan matn ketadi", (tester) async {
      final server = _server();
      await _openEmergency(tester, server);

      await _switchParents(tester);
      await tester.enterText(_parentField, '   ');
      await tester.pump();
      await _press(tester, _fullHold);
      expect(server.count('POST', emergencyOnPath), 0);
      expect(find.text('Xabar matnini yozing'), findsOneWidget);

      await tester.enterText(_parentField, ' Bolalar sport zalida, xavfsiz ');
      await tester.pump();
      await _press(tester, _fullHold);
      expect(server.count('POST', emergencyOnPath), 1);
      expect(
        (server.lastBody('POST', emergencyOnPath)! as Map)['parentMessage'],
        'Bolalar sport zalida, xavfsiz',
      );
    });

    testWidgets('yuborilmadi (FAILED) — ogohlantirish, favqulodda baribir yoqilgan', (tester) async {
      final server = _server(replies: [() => _activeWithParents(status: 'FAILED', recipients: 0)]);
      await _openEmergency(tester, server);

      await _switchParents(tester);
      await _press(tester, _fullHold);
      expect(find.byKey(const Key('emergency.band')), findsOneWidget);
      expect(find.textContaining('Ota-onalarga xabar yuborilmadi'), findsOneWidget);
      expect(find.byKey(const Key('emergency.announce')), findsOneWidget);
    });

    testWidgets("javob kelmadi — o'sha kalit; xabar o'zgarsa yoki o'chirilsa — yangi kalit", (tester) async {
      final server = _server(
        replies: [
          () => null,
          () => null,
          () => null,
          _activeWithParents,
        ],
      );
      await _openEmergency(tester, server);

      await _switchParents(tester);
      await _press(tester, _fullHold);
      await _press(tester, _fullHold);
      await scrollTo(tester, find.byKey(const Key('emergency.parentText')));
      await tester.enterText(_parentField, 'Bolalar hovlida, xavfsiz');
      await tester.pump();
      await scrollTo(tester, _hold);
      await _press(tester, _fullHold);
      await _switchParents(tester);
      await _press(tester, _fullHold);

      final keys = postKeys(server, emergencyOnPath);
      expect(keys, hasLength(4));
      expect(keys[1], keys[0], reason: "javob yo'qoldi — o'sha kalit");
      expect(keys[2], isNot(keys[1]), reason: "xabar o'zgardi");
      expect(keys[3], isNot(keys[2]), reason: "xabar o'chirildi");
      expect(server.lastBody('POST', emergencyOnPath), {'scope': 'SCHOOL', 'reason': 'Evakuatsiya'});
    });

    test("natija matni: vasiy topilmadi; server javobi o'qiladi", () {
      expect(
        emergencyParentResultText(const EmergencyParentMessage(sent: true, recipients: 0)),
        'Xabar yuboriladigan vasiy topilmadi',
      );
      expect(EmergencyParentMessage.fromJson(null), isNull);
      final parsed = EmergencyParentMessage.fromJson({'status': 'SENT', 'recipients': 3})!;
      expect((parsed.sent, parsed.recipients), (true, 3));
      expect(EmergencyParentMessage.fromJson({'status': 'FAILED'})!.sent, isFalse);
    });
  });
}
