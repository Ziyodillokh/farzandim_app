// O'quvchi kartasi (D15): sinf ichidan (D05) ochiladi, faqat ko'rish; «Kartani bloklash» — sabab bir bosishda → PIN;
// varaq yoki PIN yopilsa so'rov ketmaydi; rad etilsa — sababi; javob yo'qolsa — o'sha kalit. Sarlavha ostida
// «6-B · P-0912», «Bugun» — bugungi kirish; vasiy ilovada bo'lsa — varaqda «Ota-onaga xabar ketadi · ilova orqali».

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_student.dart';
import 'package:farzandim_teacher/features/leader/presentation/class_detail_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/leader_student_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/student_card_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import '../attendance/support.dart';
import 'manage_support.dart';
import 'support.dart';

Future<void> _openStudent(WidgetTester tester, RecordingServer server, {FakeDialer? dialer}) async {
  await pumpLeaderApp(tester, server, dialer: dialer);
  await openTab(tester, 'Davomat');
  await tapKey(tester, 'attendance.class.c-6b');
  expect(find.byType(LeaderClassPage), findsOneWidget);
  await tapKey(tester, 'class.student.s1');
  expect(find.byType(LeaderStudentPage), findsOneWidget);
}

/// «Kartani bloklash» → sabab → «Bloklash».
Future<void> _chooseBlock(WidgetTester tester, String choice) async {
  await tapKey(tester, 'student.block');
  expect(find.byKey(const Key('block.sheet')), findsOneWidget);
  await tester.tap(find.byKey(Key('block.choice.$choice')));
  await tester.pump();
  await tester.tap(find.byKey(const Key('block.confirm')));
  await settle(tester);
}

Map<String, Object?> _blockedCard(String reason) => cardJson('card-1', '0024001912', status: reason);

const _nb = '\u00A0';
const _dot = '$_nb· ';

void main() {
  testWidgets("sinf ichidan: karta, vasiy (qo'ng'iroq), davomat belgilash yo'q", (tester) async {
    final dialer = FakeDialer();
    final server = manageServer();
    await _openStudent(tester, server, dialer: dialer);

    expect(find.text('Aliyev Ali'), findsOneWidget);
    expect(find.text('0024 0019 12'), findsOneWidget);
    expect(find.text('Faol'), findsOneWidget);
    expect(find.byKey(const Key('student.block')), findsOneWidget);

    await tapKey(tester, 'student.call.g1');
    expect(dialer.calls, ['+998901234567']);

    await goBack(tester);
    expect(find.byType(LeaderClassPage), findsOneWidget);
  });

  testWidgets("varaqda «Bekor qilish» yoki PIN yopilsa — so'rov ketmaydi", (tester) async {
    final server = manageServer();
    await _openStudent(tester, server);

    await tapKey(tester, 'student.block');
    expect(tester.widget<GButton>(find.byKey(const Key('block.confirm'))).onPressed, isNull);
    await tester.tap(find.byKey(const Key('block.cancel')));
    await settle(tester);

    await _chooseBlock(tester, 'lost');
    expect(pinPrompt, findsOneWidget);
    await tester.tap(find.byKey(const Key('pinConfirm.close')));
    await settle(tester);

    expect(server.count('POST', blockPath('card-1')), 0);
    expect(find.byKey(const Key('student.error')), findsNothing);
  });

  testWidgets('«Singan» → PIN → bloklanadi, sahifa yangilanadi', (tester) async {
    var blocked = false;
    final server = manageServer()
      ..on(
        'GET',
        studentPath('s1'),
        () => (
          status: 200,
          body: leaderStudentJson(cards: [if (blocked) _blockedCard('BLOCKED') else cardJson('card-1', '0024001912')]),
        ),
      )
      ..on('POST', blockPath('card-1'), () {
        blocked = true;
        return (status: 200, body: _blockedCard('BLOCKED'));
      });
    await _openStudent(tester, server);

    await _chooseBlock(tester, 'broken');
    await enterPin(tester, testPin);
    await settle(tester);

    expect(server.lastBody('POST', blockPath('card-1')), {'reason': 'BLOCKED', 'note': 'Singan'});
    expect(server.last('POST', blockPath('card-1'))?.headers['X-Step-Up'], isNotNull);
    expect(postKeys(server, blockPath('card-1')).single, isNotNull);
    expect(find.byKey(const Key('student.blocked')), findsOneWidget);
    expect(find.text('Bloklangan'), findsOneWidget);
    expect(find.byKey(const Key('student.block')), findsNothing);
  });

  testWidgets("rad etilsa (403) — sababi; javob yo'qolsa — qayta o'sha kalit bilan", (tester) async {
    final server = manageServer();
    replySequence(server, 'POST', blockPath('card-1'), [
      () => FakeServer.error(403, 'FORBIDDEN'),
      () => null,
      () => (status: 200, body: _blockedCard('LOST')),
    ]);
    await _openStudent(tester, server);

    await _chooseBlock(tester, 'lost');
    await enterPin(tester, testPin);
    await settle(tester);
    expect(find.text("Kartani bloklashga huquqingiz yo'q."), findsOneWidget);

    await _chooseBlock(tester, 'lost');
    await enterPin(tester, testPin);
    await settle(tester);
    expect(find.textContaining("bloklangan bo'lishi mumkin"), findsOneWidget);

    await _chooseBlock(tester, 'lost');
    await enterPin(tester, testPin);
    await settle(tester);

    final keys = postKeys(server, blockPath('card-1'));
    expect(keys, hasLength(3));
    expect(keys[2], keys[1], reason: "javob yo'qoldi — o'sha kalit");
    expect(server.lastBody('POST', blockPath('card-1')), {'reason': 'LOST'});
    expect(find.byKey(const Key('student.blocked')), findsOneWidget);
  });

  testWidgets("ruxsatsiz rahbarda bloklash tugmasi yo'q; kartasiz o'quvchi — izoh", (tester) async {
    final server = manageServer()
      ..on('GET', mePath, () => (status: 200, body: manageMe(permissions: ['students.view'])))
      ..on('GET', studentPath('s1'), () => (status: 200, body: leaderStudentJson(cards: const [])));
    await _openStudent(tester, server);

    expect(find.byKey(const Key('student.block')), findsNothing);
    expect(find.byKey(const Key('student.noCard')), findsOneWidget);
  });

  group('sarlavha, bugungi kirish va ota-onaga xabar', () {
    testWidgets('«6-B · P-0912», «Kirish · 08:41 · karta», vasiy «ilovada»; varaqda — ilova orqali xabar', (
      tester,
    ) async {
      await _openStudent(tester, manageServer());

      expect(find.text('6⁠-⁠B$_dot${'P‑0912'}'), findsOneWidget);
      expect(
        find.descendant(
          of: find.byKey(const Key('student.entry')),
          matching: find.text('Kirish${_dot}08:41${_dot}karta'),
        ),
        findsOneWidget,
      );
      expect(find.textContaining('${_dot}ilovada'), findsOneWidget);

      await tapKey(tester, 'student.block');
      expect(find.byKey(const Key('block.parentNote')), findsOneWidget);
      expect(find.text('Ota-onaga xabar ketadi${_dot}ilova orqali'), findsOneWidget);
    });

    testWidgets("kioskda kirgan — «Kartasiz · 08:41, navbatchi»; vasiy ilovada emas — varaqda xabar yo'q", (
      tester,
    ) async {
      final server = manageServer()
        ..on(
          'GET',
          studentPath('s1'),
          () =>
              (status: 200, body: leaderStudentJson(guardianInApp: false, entry: entryJson('08:41', method: 'KIOSK'))),
        );
      await _openStudent(tester, server);

      expect(find.text('Kartasiz${_dot}08:41, navbatchi'), findsOneWidget);
      expect(find.textContaining('ilovada'), findsNothing);

      await tapKey(tester, 'student.block');
      expect(find.byKey(const Key('block.sheet')), findsOneWidget);
      expect(find.byKey(const Key('block.parentNote')), findsNothing);
    });

    testWidgets("bugun kirmagan; eski server (kod va kirish yo'q) — faqat sinf", (tester) async {
      final body = leaderStudentJson(entry: null)
        ..remove('studentCode')
        ..remove('entryToday');
      final server = manageServer()..on('GET', studentPath('s1'), () => (status: 200, body: body));
      await _openStudent(tester, server);

      expect(find.text('Bugun kirmagan'), findsOneWidget);
      expect(
        tester.widget<Text>(find.byKey(const Key('student.place'))).data,
        '6⁠-⁠B',
      );
    });

    test('kirish matnlari va server javobi', () {
      expect(entryTodayText(const StudentEntry(time: '07:58', method: EntryMethod.qr)), 'Kirish${_dot}07:58${_dot}QR');
      expect(
        entryTodayText(const StudentEntry(time: '09:05', method: EntryMethod.manual)),
        "Kartasiz${_dot}09:05, qo'lda",
      );
      expect(entryTodayText(null), 'Bugun kirmagan');
      expect(StudentEntry.fromJson({'time': '08:00', 'method': 'SOMETHING'})?.method, EntryMethod.manual);
      expect(StudentEntry.fromJson(null), isNull);
      expect(studentPlaceLine(null, 'P-1'), 'P‑1');
      expect(studentPlaceLine('9-A', ''), '9⁠-⁠A');
    });
  });
}
