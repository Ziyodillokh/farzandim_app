// Davomat ziddiyatlari (E23·c, TZ U31, U39): yo'nalish (`:classId` dan oldin), ro'yxat (server tartibi, ota-onaga
// xabargacha vaqt), bo'sh / xato holatlar, pastga tortib yangilash, varaq (har tur o'z tugmalari va server qiymati),
// 409 va xato, push manzili. Haqiqiy ilova (router, yadro) soxta server bilan.

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_labels.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/conflict_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/conflicts_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/conflict_sheet.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import 'requests_support.dart';
import 'support.dart';

Finder _inSheet(String text) => find.descendant(of: find.byType(ConflictSheet), matching: find.text(text));

Finder _row(String id) => find.byKey(Key('conflicts.item.$id'));

Finder _inRow(String id, String text) => find.descendant(of: _row(id), matching: find.text(text));

double _top(WidgetTester tester, String id) => tester.getTopLeft(_row(id)).dy;

Finder _choice(String name) => find.byKey(Key('conflict.choice.$name'));

void main() {
  late RecordingServer server;

  setUp(() => server = requestsServer());

  Future<void> openList(WidgetTester tester, {DateTime Function()? now}) async {
    await pumpTeacherApp(tester, server, now: now);
    await goTo(tester, AppRoutes.conflicts);
  }

  Future<void> openSheet(WidgetTester tester, String id) async {
    await tester.tap(_row(id));
    await tester.pumpAndSettle();
    expect(find.byType(ConflictSheet), findsOneWidget);
  }

  /// Varaq tugmasini bosib, javobni kutadi.
  Future<void> pick(WidgetTester tester, String choice) async {
    await tapKey(tester, 'conflict.choice.$choice');
    await settleRequests(tester);
  }

  group("yo'nalish", () {
    testWidgets('/classes/conflicts — E23·c ekrani (`:classId` sinf sahifasi uni yutib yubormaydi)', (tester) async {
      await openList(tester);

      expect(find.byType(ConflictsPage), findsOneWidget);
      expect(find.byType(ClassPage), findsNothing);
      expect(server.count('GET', todayPath('conflicts')), 0);
      expect(server.count('GET', conflictsPath), 1);
    });

    test("yordamchi id'ni kodlaydi", () {
      expect(AppRoutes.conflicts, '/classes/conflicts');
      expect(AppRoutes.conflict('k1'), '/classes/conflicts/k1');
      expect(AppRoutes.conflict('a/b c'), '/classes/conflicts/a%2Fb%20c');
    });
  });

  testWidgets("ro'yxat: server tartibi (eng eskisi birinchi), izoh, «Darsda yo'q» da ota-onaga qolgan vaqt", (
    tester,
  ) async {
    await openList(tester);

    expect(find.text('Ziddiyatlar'), findsOneWidget);
    expect(find.text(titleWithCount('Hal qilinmagan', 4).toUpperCase()), findsOneWidget);
    expect(find.byKey(const Key('conflicts.parentNote')), findsOneWidget);
    expect(_top(tester, 'k3'), lessThan(_top(tester, 'k2')));
    expect(_top(tester, 'k2'), lessThan(_top(tester, 'k4')));
    expect(_top(tester, 'k4'), lessThan(_top(tester, 'k1')));
    expect(_inRow('k1', "6-B · Darsda yo'q"), findsOneWidget);
    expect(_inRow('k2', '6-B · Maktabdan chiqib ketdi'), findsOneWidget);
    expect(_inRow('k3', '6-B · «Sababli», lekin keldi'), findsOneWidget);
    expect(_inRow('k4', '5-A · «Kelmadi», lekin keldi'), findsOneWidget);
    // 08:31 da ochilgan, soat 08:33 → ota-onaga 13 daqiqa; qolganlarida — hodisa vaqti.
    expect(_inRow('k1', '13\u00A0daq'), findsOneWidget);
    expect(_inRow('k2', '08:20'), findsOneWidget);
    expect(_inRow('k3', '08:12'), findsOneWidget);
  });

  testWidgets("«Darsda yo'q» bo'lmasa — ota-onaga xabar izohi yo'q", (tester) async {
    server.on('GET', conflictsPath, () => (status: 200, body: conflictsBody(without: {'k1'})));
    await openList(tester);

    expect(find.byKey(const Key('conflicts.parentNote')), findsNothing);
    expect(find.text(titleWithCount('Hal qilinmagan', 3).toUpperCase()), findsOneWidget);
  });

  testWidgets("ziddiyat yo'q — bo'sh holat; yuklab bo'lmadi — xato va «Qayta urinish»", (tester) async {
    var fail = true;
    server.on('GET', conflictsPath, () => fail ? FakeServer.error(500, 'INTERNAL') : (status: 200, body: <Object?>[]));
    await openList(tester);

    expect(find.byKey(const Key('conflicts.error')), findsOneWidget);

    fail = false;
    await tester.tap(find.byKey(const Key('conflicts.retry')));
    await settleRequests(tester);

    expect(find.byKey(const Key('conflicts.error')), findsNothing);
    expect(find.byKey(const Key('conflicts.empty')), findsOneWidget);
  });

  testWidgets("pastga tortish — ro'yxat serverdan qayta o'qiladi", (tester) async {
    await openList(tester);
    server.on('GET', conflictsPath, () => (status: 200, body: conflictsBody(without: {'k2'})));

    await tester.fling(find.byType(Scrollable).first, const Offset(0, 400), 1000);
    await tester.pumpAndSettle();
    await settleRequests(tester);

    expect(server.count('GET', conflictsPath), 2);
    expect(_row('k2'), findsNothing);
    expect(find.text(titleWithCount('Hal qilinmagan', 3).toUpperCase()), findsOneWidget);
  });

  group('varaq', () {
    testWidgets("«Darsda yo'q»: eshik va 1-dars, «Ota-onaga 13 daq», kanvasdagi uch tugma", (tester) async {
      await openList(tester);
      await openSheet(tester, 'k1');

      expect(find.byKey(const Key('conflict.name')), findsOneWidget);
      expect(_inSheet('DAVOMAT ZIDDIYATI · 6-\u2060B'), findsOneWidget);
      expect(_inSheet('Yusupov Kamron'), findsOneWidget);
      expect(_inSheet('07:52 da kirgan'), findsOneWidget);
      expect(_inSheet('1-dars · 08:31'), findsOneWidget);
      expect(_inSheet("Darsda yo'q"), findsOneWidget);
      expect(_inSheet('Ota-onaga 13\u00A0daq'), findsOneWidget);
      expect(_choice('foundInSchool'), findsOneWidget);
      expect(_choice('leftEarly'), findsOneWidget);
      expect(_choice('excused'), findsOneWidget);
      expect(_inSheet('Topildi — maktabda'), findsOneWidget);
    });

    testWidgets("ota-onaga qolgan vaqt o'zi yangilanadi; 15 daqiqa o'tgach — «Ota-onaga xabar ketdi»", (tester) async {
      var now = testNow;
      await openList(tester, now: () => now);
      await openSheet(tester, 'k1');
      expect(_inSheet('Ota-onaga 13\u00A0daq'), findsOneWidget);

      now = now.add(const Duration(minutes: 1));
      await tester.pump(const Duration(seconds: 15));
      expect(_inSheet('Ota-onaga 12\u00A0daq'), findsOneWidget);
      expect(_inRow('k1', '12\u00A0daq'), findsOneWidget);

      now = now.add(const Duration(minutes: 12));
      await tester.pump(const Duration(seconds: 15));
      expect(_inSheet('Ota-onaga xabar ketdi'), findsOneWidget);
      expect(_inRow('k1', 'Xabar ketdi'), findsOneWidget);
    });

    testWidgets("«Topildi — maktabda» — `{}` (yozuv shundayligicha); varaq yopiladi, ro'yxatdan chiqadi", (
      tester,
    ) async {
      server.on('POST', conflictResolvePath('k1'), () => (status: 200, body: conflictResolvedJson('k1')));
      await openList(tester);
      await openSheet(tester, 'k1');

      await pick(tester, 'foundInSchool');

      expect(server.lastBody('POST', conflictResolvePath('k1')), isEmpty);
      expect(find.byType(ConflictSheet), findsNothing);
      expect(find.text('Tasdiqlandi: Yusupov Kamron'), findsOneWidget);
      expect(_row('k1'), findsNothing);
      expect(find.text(titleWithCount('Hal qilinmagan', 3).toUpperCase()), findsOneWidget);
    });

    testWidgets('«Erta ketdi» — `status: LEFT_EARLY` (sababni server ziddiyatdan tuzadi)', (tester) async {
      server.on(
        'POST',
        conflictResolvePath('k1'),
        () => (status: 200, body: conflictResolvedJson('k1', resolution: 'CHANGED')),
      );
      await openList(tester);
      await openSheet(tester, 'k1');

      await pick(tester, 'leftEarly');

      expect(server.lastBody('POST', conflictResolvePath('k1')), {'status': 'LEFT_EARLY'});
      expect(find.text('Yusupov Kamron — «Erta ketdi»'), findsOneWidget);
      expect(_row('k1'), findsNothing);
    });

    testWidgets('chiqib ketdi: eshik va chiqish vaqti; «Erta ketdi» asosiy, «Sababli», «Ruxsat bilan chiqdi» — `{}`', (
      tester,
    ) async {
      server.on('POST', conflictResolvePath('k2'), () => (status: 200, body: conflictResolvedJson('k2')));
      await openList(tester);
      await openSheet(tester, 'k2');

      expect(_inSheet('07:48 da kirgan'), findsOneWidget);
      expect(_inSheet('08:20 da chiqib ketdi'), findsOneWidget);
      expect(find.byKey(const Key('conflict.parentNotice')), findsNothing);
      expect(_choice('leftEarly'), findsOneWidget);
      expect(_choice('excused'), findsOneWidget);
      expect(
        tester.getTopLeft(_choice('leftEarly')).dy,
        lessThan(tester.getTopLeft(_choice('wentOutAllowed')).dy),
      );

      await pick(tester, 'wentOutAllowed');

      expect(server.lastBody('POST', conflictResolvePath('k2')), isEmpty);
      expect(find.text('Tasdiqlandi: Aliyev Ali'), findsOneWidget);
    });

    testWidgets('«Sababli», lekin keldi: «Keldi» / «Kechikdi» — holat, «Sababli qolsin» — `{}`', (tester) async {
      server.on(
        'POST',
        conflictResolvePath('k3'),
        () => (status: 200, body: conflictResolvedJson('k3', resolution: 'CHANGED')),
      );
      await openList(tester);
      await openSheet(tester, 'k3');

      expect(_inSheet('Belgilangan'), findsOneWidget);
      expect(_inSheet('Sababli'), findsOneWidget);
      expect(_inSheet('08:12 da keldi'), findsOneWidget);
      expect(_choice('present'), findsOneWidget);
      expect(_choice('keepExcused'), findsOneWidget);

      await pick(tester, 'late');

      expect(server.lastBody('POST', conflictResolvePath('k3')), {'status': 'LATE'});
      expect(find.text('Karimova Aziza — «Kechikdi»'), findsOneWidget);
    });

    testWidgets("«Kelmadi», lekin keldi: hozirgi holat ko'rinadi; «Kelmadi» — `status: ABSENT`", (tester) async {
      server.on(
        'POST',
        conflictResolvePath('k4'),
        () => (status: 200, body: conflictResolvedJson('k4', resolution: 'CHANGED')),
      );
      await openList(tester);
      await openSheet(tester, 'k4');

      expect(_inSheet('DAVOMAT ZIDDIYATI · 5-\u2060A'), findsOneWidget);
      expect(_inSheet('Kelmadi'), findsWidgets);
      expect(_inSheet('Hozirgi holat'), findsOneWidget);
      expect(_inSheet('Kechikdi'), findsOneWidget);
      expect(_choice('confirmArrived'), findsOneWidget);

      await pick(tester, 'absent');

      expect(server.lastBody('POST', conflictResolvePath('k4')), {'status': 'ABSENT'});
    });

    testWidgets("so'rov ketayotganda tugmalar yopiq — ikkinchi bosish yuborilmaydi", (tester) async {
      final reply = Completer<Reply>();
      server.on('POST', conflictResolvePath('k1'), () => reply.future);
      await openList(tester);
      await openSheet(tester, 'k1');

      // Javob kelguncha aylanuvchi belgi — `pumpAndSettle` emas, kadrlar.
      await tapKey(tester, 'conflict.choice.foundInSchool');
      await tester.pump(const Duration(milliseconds: 1));
      await tester.pump();
      expect(find.text('Yuborilmoqda…'), findsOneWidget);
      await tester.tap(_choice('leftEarly'), warnIfMissed: false);
      await tester.pump(const Duration(milliseconds: 1));
      await tester.pump();
      expect(server.count('POST', conflictResolvePath('k1')), 1);

      reply.complete((status: 200, body: conflictResolvedJson('k1')));
      await settleRequests(tester);
      expect(find.byType(ConflictSheet), findsNothing);
      expect(server.count('POST', conflictResolvePath('k1')), 1);
    });

    testWidgets("boshqa joyda hal qilingan (409) — ro'yxat yangilanadi, varaq buni aytadi; faqat «Yopish»", (
      tester,
    ) async {
      await openList(tester);
      server
        ..on('POST', conflictResolvePath('k1'), () => alreadyHandled('RESOLVED'))
        ..on('GET', conflictsPath, () => (status: 200, body: conflictsBody(without: {'k1'})));
      await openSheet(tester, 'k1');

      await pick(tester, 'leftEarly');

      expect(find.byKey(const Key('conflict.stale')), findsOneWidget);
      expect(find.text(conflictStaleText), findsOneWidget);
      expect(_choice('foundInSchool'), findsNothing);
      expect(server.count('GET', conflictsPath), 2);

      await tapKey(tester, 'conflict.close');
      await tester.pumpAndSettle();
      expect(find.byType(ConflictSheet), findsNothing);
      expect(_row('k1'), findsNothing);
      expect(find.byType(SnackBar), findsNothing);
    });

    testWidgets("server xatosi — varaqda xabar, tugmalar qayta bosiladi, ro'yxat o'zgarmaydi", (tester) async {
      server.on('POST', conflictResolvePath('k1'), () => FakeServer.error(500, 'INTERNAL'));
      await openList(tester);
      await openSheet(tester, 'k1');

      await pick(tester, 'excused');

      expect(server.lastBody('POST', conflictResolvePath('k1')), {'status': 'EXCUSED'});
      expect(find.byKey(const Key('conflict.notice')), findsOneWidget);
      expect(find.byType(ConflictSheet), findsOneWidget);
      expect(_row('k1'), findsOneWidget);

      await pick(tester, 'excused');
      expect(server.count('POST', conflictResolvePath('k1')), 2);
    });
  });

  group('kirish nuqtalari', () {
    testWidgets("push (`/classes/conflicts/:id`) — ro'yxat va shu ziddiyat varag'i ochiq", (tester) async {
      await pumpTeacherApp(tester, server);
      await goTo(tester, AppRoutes.conflict('k2'));

      expect(find.byType(ConflictsPage), findsOneWidget);
      expect(find.byType(ClassPage), findsNothing);
      expect(find.byKey(const Key('conflict.name')), findsOneWidget);
      expect(_inSheet('Aliyev Ali'), findsOneWidget);
    });

    testWidgets("push'dagi ziddiyat ro'yxatda yo'q (hal qilingan) — ro'yxat va xabar", (tester) async {
      await pumpTeacherApp(tester, server);
      await goTo(tester, AppRoutes.conflict('k-old'));

      expect(find.byType(ConflictsPage), findsOneWidget);
      expect(find.byType(ConflictSheet), findsNothing);
      expect(find.text(conflictMissingText), findsOneWidget);
    });
  });
}
