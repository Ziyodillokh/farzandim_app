// Katta shrift (egasi qoidasi «Matn buzilmaydi»): 1.6× va 2.0× da «Boshqaruv» ekranlari — hub, favqulodda (ota-onalarga
// xabar bilan), xodimlar, xodim varag'i (kod bilan), yangi xodim, o'quvchi kartasi va bloklash varag'i, istisnolar,
// eslatmalar, «Maktab» tez amallari — toshib ketish yo'q, uzun ismlar so'z o'rtasidan uzilmaydi, matn qirqilmaydi.
// Ilova shriftlari bilan.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_lock.dart';
import '../../support/readable_text.dart';
import '../attendance/support.dart';
import 'manage_support.dart';
import 'support.dart';

const _longName = 'Abdurahmonova Muxlisaxon Baxtiyor qizi';

RecordingServer _longServer({bool emergency = false}) {
  final server = manageServer(emergency: emergency)
    ..on('GET', mePath, () => (status: 200, body: manageMe(name: _longName)))
    ..on(
      'GET',
      staffListPath,
      () => (
        status: 200,
        body: staffListJson(
          items: [
            staffItemJson(
              'st-hr',
              _longName,
              role: 'HOMEROOM',
              position: "Sinf rahbari, boshlang'ich ta'lim o'qituvchisi",
              classNames: const ['10-A', '10-B', '11-A', '11-B'],
            ),
            staffItemJson(
              'st-new',
              'Xudoyberdiyev Muhammadamin',
              position: 'Chaqiruvgacha tayyorgarlik',
              appConnected: false,
            ),
          ],
        ),
      ),
    )
    ..on('GET', staffCardPath('st-hr'), () => (status: 200, body: staffCardJson(name: _longName)))
    ..on('POST', appCodePath('st-hr'), () => (status: 200, body: activationJson(kind: 'RESET')))
    ..on(
      'GET',
      studentPath('s1'),
      () => (
        status: 200,
        body: {
          ...leaderStudentJson(),
          'fullName': "Nurmuhammedova Shahrizoda Abdug'aniyevna",
          'studentCode': 'P-10912',
          'entryToday': entryJson('08:41', method: 'KIOSK'),
          'guardians': [
            {
              'id': 'g1',
              'fullName': "Nurmuhammedova Zulfiyaxon Abdug'aniyevna",
              'relation': 'MOTHER',
              'phone': '+998901234567',
              'inApp': true,
            },
          ],
        },
      ),
    )
    ..on('GET', studentsSummaryPath, () => (status: 200, body: studentsSummaryJson(total: 1248, withoutCard: 115)))
    ..on('GET', paymentsSummaryPath, () => (status: 200, body: paymentSummaryJson(open: 128)))
    ..on(
      'GET',
      exceptionsPath,
      () => (
        status: 200,
        body: exceptionsJson([
          exceptionJson(
            'ex-1',
            student: "Nurmuhammedova Shahrizoda Abdug'aniyevna",
            className: '11-A',
            until: '2026-12-31T12:45:00.000Z',
            reason: 'Shifokor qabuli: tish shifokori, ota-onasi maktabga yozma ariza bilan murojaat qilgan',
            byName: _longName,
          ),
        ]),
      ),
    )
    ..on(
      'GET',
      remindersPath,
      () => (
        status: 200,
        body: remindersJson([
          reminderJson(
            'r1',
            kind: 'SCHEDULE_CHANGE',
            title: "Ota-onalar umumiy yig'ilishi: chorak yakunlari va qishki ta'til tartibi muhokamasi",
            repeat: 'MONTHLY',
            audienceKind: 'CLASSES',
            audienceNames: const ['10-A', '10-B', '11-A', '11-B', '11-V'],
            recipients: 1248,
          ),
        ]),
      ),
    );
  return server;
}

void _expectReadable(WidgetTester tester) {
  expectNoMidWordBreaks(tester);
  expectNoClippedText(tester);
}

/// Ekran bo'ylab pastga aylantirib, har qadamda tekshiradi.
Future<void> _checkWholeScreen(WidgetTester tester) async {
  _expectReadable(tester);
  final scrollable = find.byType(Scrollable).first;
  for (var step = 0; step < 8; step++) {
    await tester.drag(scrollable, const Offset(0, -400));
    await tester.pumpAndSettle();
    _expectReadable(tester);
  }
  await tester.drag(scrollable, const Offset(0, 4000));
  await tester.pumpAndSettle();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(loadAppFonts);

  for (final scale in [1.6, 2.0]) {
    testWidgets('$scale× shrift: D03 tez amallar, D10, D11, D12, D13 toshmaydi', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pumpLeaderApp(tester, _longServer());

      // D03 tez amallar.
      await _checkWholeScreen(tester);

      // D10.
      await openTab(tester, 'Boshqaruv');
      expect(find.byKey(const Key('manage.mode')), findsOneWidget);
      await _checkWholeScreen(tester);

      // D11 — «Boshqa» izohi va ota-onalarga xabar matni bilan.
      await tapKey(tester, 'manage.emergency');
      await tapKey(tester, 'emergency.reason.other');
      await tapKey(tester, 'emergency.parents.switch');
      expect(find.byKey(const Key('emergency.parentText')), findsOneWidget);
      await _checkWholeScreen(tester);
      await goBack(tester);

      // Istisnolar va eslatmalar.
      await tapKey(tester, 'manage.mode.exceptions');
      expect(find.byKey(const Key('exceptions.item.ex-1')), findsOneWidget);
      await _checkWholeScreen(tester);
      await goBack(tester);
      await tapKey(tester, 'manage.tile.reminders');
      expect(find.byKey(const Key('reminders.item.r1')), findsOneWidget);
      await _checkWholeScreen(tester);
      await goBack(tester);

      // D12 — «Bugun ilovada» va filtrlar.
      await tapKey(tester, 'manage.tile.staff');
      expect(find.byKey(const Key('staff.summary.connected')), findsOneWidget);
      await _checkWholeScreen(tester);

      // D13 kod bilan.
      await tapKey(tester, 'staff.row.st-hr');
      await tapKey(tester, 'staffCard.code');
      _expectReadable(tester);
      await tester.tap(find.byKey(const Key('code.confirm')));
      await settle(tester);
      await enterPin(tester, testPin);
      await settle(tester);
      expect(find.byKey(const Key('invite.panel')), findsOneWidget);
      await _checkWholeScreen(tester);

      // To'xtatish varag'i.
      await tapKey(tester, 'staffCard.suspend');
      _expectReadable(tester);

      expect(tester.takeException(), isNull);
    });

    testWidgets("$scale× shrift: favqulodda tasma, D14, D15 va bloklash varag'i toshmaydi", (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pumpLeaderApp(tester, _longServer(emergency: true));

      // Favqulodda tasma (D10).
      await openTab(tester, 'Boshqaruv');
      expect(find.byKey(const Key('emergency.band')), findsOneWidget);
      await _checkWholeScreen(tester);

      // D14.
      await tapKey(tester, 'manage.tile.staff');
      await tapKey(tester, 'staff.add');
      await tapKey(tester, 'newStaff.submit');
      await _checkWholeScreen(tester);
      await tapKey(tester, 'newStaff.role.HOMEROOM');
      await _checkWholeScreen(tester);
      await goBack(tester);
      await goBack(tester);

      // D15.
      await openTab(tester, 'Davomat');
      await tapKey(tester, 'attendance.class.c-6b');
      await tapKey(tester, 'class.student.s1');
      expect(find.byKey(const Key('student.entry')), findsOneWidget);
      await _checkWholeScreen(tester);
      await tapKey(tester, 'student.block');
      expect(find.byKey(const Key('block.parentNote')), findsOneWidget);
      _expectReadable(tester);

      expect(tester.takeException(), isNull);
    });

    testWidgets('$scale× shrift: favqulodda yoqilgach — ota-onalarga xabar natijasi toshmaydi', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      var active = false;
      final server = _longServer()
        ..on('GET', overviewPath, () => (status: 200, body: overviewJson(emergency: active)))
        ..on('POST', emergencyOnPath, () {
          active = true;
          return (
            status: 200,
            body: {
              ...emergencyJson(active: true),
              'parentMessage': {'status': 'FAILED', 'announcementId': null, 'recipients': 0},
            },
          );
        });
      await pumpLeaderApp(tester, server);
      await openTab(tester, 'Boshqaruv');
      await tapKey(tester, 'manage.emergency');
      await tapKey(tester, 'emergency.parents.switch');

      final hold = find.byKey(const Key('emergency.hold'));
      await scrollTo(tester, hold);
      final gesture = await tester.startGesture(tester.getCenter(hold));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 3100));
      await gesture.up();
      await settle(tester);

      expect(find.byKey(const Key('emergency.parentResult')), findsOneWidget);
      await _checkWholeScreen(tester);
      expect(tester.takeException(), isNull);
    });
  }
}
