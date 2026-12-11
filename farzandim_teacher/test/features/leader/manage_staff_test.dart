// Xodimlar (D12–D14): ro'yxat (saralash, qidiruv), xodim varag'i (faollik sonlari yo'q — «Ustoz kafolati»), to'xtatish
// sabab bilan, ulanish kodi (QR), ilovadan chiqarish — har biri PIN bilan; yangi xodim → kod; `Idempotency-Key`.

import 'package:farzandim_teacher/features/leader/presentation/manage/new_staff_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_detail_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import '../attendance/support.dart';
import 'manage_support.dart';
import 'support.dart';

Finder _field(String key) => find.descendant(
  of: find.byKey(Key(key), skipOffstage: false),
  matching: find.byType(EditableText, skipOffstage: false),
);

Future<void> _openStaff(WidgetTester tester, RecordingServer server) async {
  await openManage(tester, server);
  await tapKey(tester, 'manage.tile.staff');
  expect(find.byType(StaffPage), findsOneWidget);
}

Future<void> _openCard(WidgetTester tester, RecordingServer server) async {
  await _openStaff(tester, server);
  await tapKey(tester, 'staff.row.st-hr');
  expect(find.byType(StaffDetailPage), findsOneWidget);
}

/// Forma boshiga (ro'yxat faqat ko'ringan qismini quradi).
Future<void> _scrollTop(WidgetTester tester) async {
  await tester.drag(find.byType(Scrollable).first, const Offset(0, 3000));
  await tester.pumpAndSettle();
}

Future<void> _pin(WidgetTester tester) async {
  expect(pinPrompt, findsOneWidget);
  await enterPin(tester, testPin);
  await settle(tester);
}

Future<void> _closePin(WidgetTester tester) async {
  expect(pinPrompt, findsOneWidget);
  await tester.tap(find.byKey(const Key('pinConfirm.close')));
  await settle(tester);
}

/// Yangi xodim formasi: o'qituvchi, 7-A va 8-A, Ingliz tili.
Future<void> _fillTeacher(WidgetTester tester, {String phone = '90 123 45 67'}) async {
  await tester.enterText(_field('newStaff.name'), 'Ergasheva Lola');
  await tester.enterText(_field('newStaff.phone'), phone);
  await tester.pump();
  await tapKey(tester, 'newStaff.class.c-7a');
  await tapKey(tester, 'newStaff.class.c-8a');
  await tapKey(tester, 'newStaff.subject.ENGLISH');
}

Future<RecordingServer> _openNew(WidgetTester tester, {List<Reply? Function()>? replies}) async {
  final server = manageServer();
  replySequence(
    server,
    'POST',
    staffListPath,
    replies ??
        [
          () => (
            status: 201,
            body: {
              'staff': staffCardJson(id: 'st-new', name: 'Ergasheva Lola', role: 'TEACHER', appConnected: false),
              'activation': activationJson(),
            },
          ),
        ],
  );
  await _openStaff(tester, server);
  await tapKey(tester, 'staff.add');
  expect(find.byType(NewStaffPage), findsOneWidget);
  return server;
}

void main() {
  group("ro'yxat (D12)", () {
    testWidgets('holatlar, saralash va qidiruv', (tester) async {
      await _openStaff(
        tester,
        manageServer()..on('GET', staffListPath, () => (status: 200, body: staffListJson(inAppToday: 2))),
      );

      // Bugun ilovani ochganlar — faqat umumiy son (kim qachon kirgani yo'q).
      expect(find.text('Bugun ilovada\u00A0· 2\u00A0/\u00A05'), findsOneWidget);
      expect(find.text('Telefoni ulangan\u00A0· 3\u00A0/\u00A05'), findsOneWidget);
      for (final id in ['st-dir', 'st-adm', 'st-hr', 'st-new', 'st-duty']) {
        expect(find.byKey(Key('staff.row.$id'), skipOffstage: false), findsOneWidget, reason: id);
      }
      expect(find.text('Ulanmagan'), findsOneWidget);
      expect(find.text("To'xtatilgan"), findsOneWidget);
      // Filtrlar — ixcham tabletkalar bitta qatorda (har biri butun qatorni egallamaydi).
      final all = tester.getRect(find.byKey(const Key('staff.filter.all')));
      final notConnected = tester.getRect(find.byKey(const Key('staff.filter.notConnected')));
      expect(all.width, lessThan(tester.getSize(find.byKey(const Key('staff.search'))).width / 2));
      expect(notConnected.top, all.top, reason: 'filtrlar bir qatorda');

      await tapKey(tester, 'staff.filter.notConnected');
      expect(find.byKey(const Key('staff.row.st-new')), findsOneWidget);
      expect(find.byKey(const Key('staff.row.st-hr')), findsNothing);

      // «Navbatchi · 1» — navbatchilar (to'xtatilgani ham).
      expect(find.text('Navbatchi\u00A0· 1'), findsOneWidget);
      await tapKey(tester, 'staff.filter.duty');
      expect(find.byKey(const Key('staff.row.st-duty')), findsOneWidget);
      expect(find.byKey(const Key('staff.row.st-hr')), findsNothing);
      expect(find.byKey(const Key('staff.row.st-new')), findsNothing);

      await tapKey(tester, 'staff.filter.all');
      await tester.enterText(_field('staff.search'), '6-b');
      await tester.pump();
      expect(find.byKey(const Key('staff.row.st-hr')), findsOneWidget);
      expect(find.byKey(const Key('staff.row.st-new')), findsNothing);

      await tester.enterText(_field('staff.search'), 'yoq');
      await tester.pump();
      expect(find.byKey(const Key('staff.empty')), findsOneWidget);
    });

    testWidgets("navbatchi yo'q — «Navbatchi» filtri ko'rinmaydi; eski server — ulanganlar soni", (tester) async {
      final items = (staffListJson()['items']! as List).cast<Map<String, Object?>>();
      final body = staffListJson(items: items.where((row) => row['role'] != 'DUTY').toList());
      (body['summary']! as Map<String, Object?>).remove('inAppToday');
      await _openStaff(tester, manageServer()..on('GET', staffListPath, () => (status: 200, body: body)));

      expect(find.byKey(const Key('staff.filter.duty')), findsNothing);
      expect(find.text('Bugun ilovada\u00A0· 3\u00A0/\u00A04'), findsOneWidget);
    });

    testWidgets("admin: «Yangi xodim» yo'q (faqat direktor)", (tester) async {
      await _openStaff(tester, manageServer(role: 'ADMIN'));
      expect(find.byKey(const Key('staff.add')), findsNothing);
    });

    testWidgets('yuklanmasa — xato va qayta urinish', (tester) async {
      final server = manageServer()..on('GET', staffListPath, () => FakeServer.error(500, 'INTERNAL'));
      await openManage(tester, server);
      await tapKey(tester, 'manage.tile.staff');
      expect(find.byKey(const Key('staff.error')), findsOneWidget);

      server.on('GET', staffListPath, () => (status: 200, body: staffListJson()));
      await tapKey(tester, 'staff.retry');
      expect(find.byKey(const Key('staff.row.st-hr')), findsOneWidget);
    });
  });

  group("xodim varag'i (D13)", () {
    testWidgets("vakolatlar bor, faollik sonlari yo'q («Ustoz kafolati»)", (tester) async {
      await _openCard(tester, manageServer());

      expect(find.byKey(const Key('staffCard.name')), findsOneWidget);
      expect(find.text('6\u2060-\u2060B\u00A0· Sinf rahbari'), findsOneWidget);
      expect(find.text('7\u2060-\u2060A\u00A0· Matematika'), findsOneWidget);
      expect(find.textContaining('15/15'), findsNothing);
      expect(find.textContaining('faollik'), findsNothing);
      expect(find.textContaining('daqiqa'), findsNothing);
      expect(find.textContaining("Yo'qlama"), findsNothing);
      expect(find.byKey(const Key('staffCard.revoke')), findsOneWidget);
      expect(find.byKey(const Key('staffCard.suspend')), findsOneWidget);
    });

    testWidgets("to'xtatish: sabab shart; PIN yopilsa — so'rov yo'q; PIN bilan — sabab bilan ketadi", (tester) async {
      final server = manageServer()
        ..on('POST', suspendPath('st-hr'), () => (status: 200, body: staffCardJson(active: false)));
      await _openCard(tester, server);

      await tapKey(tester, 'staffCard.suspend');
      await tester.tap(find.byKey(const Key('suspend.confirm')));
      await tester.pump();
      expect(find.text('Sababni yozing'), findsOneWidget);
      await tester.tap(find.byKey(const Key('suspend.preset.0')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('suspend.confirm')));
      await settle(tester);
      await _closePin(tester);
      expect(server.count('POST', suspendPath('st-hr')), 0);

      server.on('GET', staffCardPath('st-hr'), () => (status: 200, body: staffCardJson(active: false)));
      await tapKey(tester, 'staffCard.suspend');
      await tester.enterText(_field('suspend.reason'), "Ta'tilda, 20-dekabrgacha");
      await tester.tap(find.byKey(const Key('suspend.confirm')));
      await settle(tester);
      await _pin(tester);

      expect(server.lastBody('POST', suspendPath('st-hr')), {'reason': "Ta'tilda, 20-dekabrgacha"});
      expect(server.last('POST', suspendPath('st-hr'))?.headers['X-Step-Up'], isNotNull);
      expect(find.byKey(const Key('staffCard.done')), findsOneWidget);
      expect(find.byKey(const Key('staffCard.resume')), findsOneWidget);
    });

    testWidgets('ulanish kodi: ulangan xodimda — ogohlantirish, PIN bilan — QR va kod', (tester) async {
      final server = manageServer()
        ..on('POST', appCodePath('st-hr'), () => (status: 200, body: activationJson(kind: 'RESET')));
      await _openCard(tester, server);

      await tapKey(tester, 'staffCard.code');
      expect(find.byKey(const Key('code.sheet')), findsOneWidget);
      await tester.tap(find.byKey(const Key('code.confirm')));
      await settle(tester);
      await _pin(tester);

      expect(server.count('POST', appCodePath('st-hr')), 1);
      expect(postKeys(server, appCodePath('st-hr')).single, isNotNull);
      expect(find.byType(QrImageView), findsOneWidget);
      expect(find.text('ABCD-EFG-HJK'), findsOneWidget);
      expect(find.byKey(const Key('invite.expiry')), findsOneWidget);
    });

    testWidgets("ilovadan chiqarish rad etilsa (403) — sababi sahifada; qayta — o'sha natija", (tester) async {
      final server = manageServer()..on('POST', revokePath('st-hr'), () => FakeServer.error(403, 'FORBIDDEN'));
      await _openCard(tester, server);

      await tapKey(tester, 'staffCard.revoke');
      await tester.tap(find.byKey(const Key('revoke.confirm')));
      await settle(tester);
      await _pin(tester);
      expect(find.byKey(const Key('staffCard.error')), findsOneWidget);
      expect(find.text("Bu amal uchun huquqingiz yo'q."), findsOneWidget);

      server.on('POST', revokePath('st-hr'), () => (status: 200, body: {'revoked': 1}));
      await tapKey(tester, 'staffCard.revoke');
      await tester.tap(find.byKey(const Key('revoke.confirm')));
      await settle(tester);
      await _pin(tester);
      expect(find.byKey(const Key('staffCard.error')), findsNothing);
      expect(find.text('Ilovadan chiqarildi.'), findsOneWidget);
    });

    testWidgets("admin: to'xtatish yo'q, o'zini boshqara olmaydi", (tester) async {
      final server = manageServer(role: 'ADMIN')
        ..on('GET', staffCardPath('st-hr'), () => (status: 200, body: staffCardJson(id: 'staff-1')));
      await _openCard(tester, server);
      expect(find.byKey(const Key('staffCard.suspend')), findsNothing);
      expect(find.byKey(const Key('staffCard.revoke')), findsNothing);
      expect(find.byKey(const Key('staffCard.code')), findsNothing);
    });
  });

  group('yangi xodim (D14)', () {
    testWidgets("tekshiruv → PIN → QR kod; yaratish javobidagi kod, alohida so'ralmaydi", (tester) async {
      final server = await _openNew(tester);

      await tapKey(tester, 'newStaff.submit');
      expect(find.text('Ism familiyani yozing'), findsOneWidget);
      expect(server.count('POST', staffListPath), 0);

      await _fillTeacher(tester);
      await tapKey(tester, 'newStaff.submit');
      await _pin(tester);

      expect(server.lastBody('POST', staffListPath), {
        'fullName': 'Ergasheva Lola',
        'position': "Ingliz tili o'qituvchisi",
        'phone': '+998901234567',
        'role': 'TEACHER',
        'classIds': ['c-7a', 'c-8a'],
        'subject': 'ENGLISH',
      });
      expect(postKeys(server, staffListPath).single, isNotNull);
      expect(find.byKey(const Key('newStaff.created')), findsOneWidget);
      expect(find.byType(QrImageView), findsOneWidget);
      expect(server.count('POST', appCodePath('st-new')), 0);

      await tapKey(tester, 'newStaff.finish');
      expect(find.byType(StaffPage), findsOneWidget);
      expect(server.count('GET', staffListPath), greaterThanOrEqualTo(2));
    });

    testWidgets("sinf rahbari: rahbari bor sinf tanlanmaydi, fan so'ralmaydi", (tester) async {
      final server = await _openNew(tester);
      await tapKey(tester, 'newStaff.role.HOMEROOM');
      expect(find.byKey(const Key('newStaff.subjects')), findsNothing);

      await tester.enterText(_field('newStaff.name'), 'Nazarova Saida');
      await tester.enterText(_field('newStaff.phone'), '+998 93 555 11 22');
      await tapKey(tester, 'newStaff.class.c-6b');
      await tapKey(tester, 'newStaff.class.c-7a');
      await tapKey(tester, 'newStaff.submit');
      await _pin(tester);

      expect(server.lastBody('POST', staffListPath)?['classIds'], ['c-7a']);
      expect(server.lastBody('POST', staffListPath)?['role'], 'HOMEROOM');
      expect(server.lastBody('POST', staffListPath)?.containsKey('subject'), isFalse);
    });

    testWidgets("PIN yopilsa — so'rov yo'q, forma qoladi", (tester) async {
      final server = await _openNew(tester);
      await _fillTeacher(tester);
      await tapKey(tester, 'newStaff.submit');
      await _closePin(tester);

      expect(server.count('POST', staffListPath), 0);
      expect(find.byType(NewStaffPage), findsOneWidget);
      await _scrollTop(tester);
      expect(tester.widget<EditableText>(_field('newStaff.name')).controller.text, 'Ergasheva Lola');
    });

    testWidgets("javob kelmasa — o'sha kalit; server rad etsa (400) — sababi va yangi kalit", (tester) async {
      final server = await _openNew(
        tester,
        replies: [
          () => null,
          () => (status: 400, body: {'statusCode': 400, 'code': 'VALIDATION', 'message': 'phone: invalid'}),
          () => (
            status: 201,
            body: {
              'staff': staffCardJson(id: 'st-new', name: 'Ergasheva Lola', role: 'TEACHER', appConnected: false),
              'activation': null,
            },
          ),
        ],
      );
      await _fillTeacher(tester);

      await tapKey(tester, 'newStaff.submit');
      await _pin(tester);
      expect(find.byKey(const Key('newStaff.error')), findsOneWidget);

      await tapKey(tester, 'newStaff.submit');
      await _pin(tester);
      expect(find.textContaining("Telefon raqami noto'g'ri"), findsOneWidget);

      await tapKey(tester, 'newStaff.submit');
      await _pin(tester);

      final keys = postKeys(server, staffListPath);
      expect(keys, hasLength(3));
      expect(keys[1], keys[0], reason: "javob yo'qoldi — o'sha kalit");
      expect(keys[2], isNot(keys[1]), reason: '400 — yangi kalit');
      // Kod berilmagan — varaqdan olinadi.
      expect(find.byKey(const Key('newStaff.noCode')), findsOneWidget);
    });

    testWidgets("noto'g'ri telefon — yuborilmaydi", (tester) async {
      final server = await _openNew(tester);
      await _fillTeacher(tester, phone: '12345');
      await tapKey(tester, 'newStaff.submit');
      expect(pinPrompt, findsNothing);
      expect(server.count('POST', staffListPath), 0);
      await _scrollTop(tester);
      expect(find.textContaining('+998 va 9 ta raqam'), findsOneWidget);
    });
  });
}
