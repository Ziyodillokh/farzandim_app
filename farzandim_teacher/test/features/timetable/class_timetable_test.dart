// Rahbar «Dars jadvali» (`timetable.manage`): «Boshqaruv» plitkasi ruxsatga qarab, sinf tanlovi (parallel, qidiruv),
// haftalik ko'rinish (bugun tanlangan), katak tahriri → qoralama → «Saqlash» (butun hafta bitta PUT), server 400 —
// kataklarga, «Kunni nusxalash», «Bekor qilish» va saqlanmagan o'zgarish bilan chiqish.

import 'package:farzandim_teacher/features/timetable/presentation/class_timetable_page.dart';
import 'package:farzandim_teacher/features/timetable/presentation/timetable_classes_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../leader/manage_support.dart';
import 'timetable_support.dart';

const _nb = ' ';
const _dot = '$_nb· ';

Map<String, Object?> _physicsLesson() => lessonJson(
  'l6',
  3,
  4,
  'physics',
  room: '305',
  teacherName: 'Karimov Bekzod',
  teacher: (staffId: 'st-phys', fullName: 'Karimov Bekzod', pinned: true),
);

/// Bo'sh katakka fan (o'qituvchi o'zi tanlanadi), ixtiyoriy xona.
Future<void> _fillCell(WidgetTester tester, int weekday, int periodNo, String subject, {String? room}) async {
  await tapShown(tester, cellRow(weekday, periodNo));
  await tapKey(tester, 'lessonEditor.subject.$subject');
  if (room != null) {
    await tester.enterText(find.byKey(const Key('lessonEditor.room')), room);
    await tester.pump();
  }
  await tapKey(tester, 'lessonEditor.done');
}

void main() {
  testWidgets('zavuch: plitka → sinf tanlovi (parallel, qidiruv) → bugungi kun jadvali', (tester) async {
    final server = timetableServer();
    await openManage(tester, server);

    expect(find.byKey(const Key('manage.tile.timetable')), findsOneWidget);
    await scrollTo(tester, find.byKey(const Key('manage.panelOnly')));
    expect(find.text('Import va sozlamalar — Maktab panelida.'), findsOneWidget);

    await tapKey(tester, 'manage.tile.timetable');
    expect(find.byType(TimetableClassesPage), findsOneWidget);
    expect(find.byKey(const Key('timetableClasses.grade.5')), findsOneWidget);
    expect(find.byKey(const Key('timetableClasses.grade.11')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('timetableClasses.search')), '11a');
    await tester.pump();
    expect(find.byKey(const Key('timetableClasses.class.c-11a')), findsOneWidget);
    expect(find.byKey(const Key('timetableClasses.class.c-5a')), findsNothing);
    await tester.enterText(find.byKey(const Key('timetableClasses.search')), '9-z');
    await tester.pump();
    expect(find.byKey(const Key('timetableClasses.empty')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('timetableClasses.search')), '');
    await tester.pump();

    await tapKey(tester, 'timetableClasses.class.c-5a');
    expect(find.byType(ClassTimetablePage), findsOneWidget);
    expect(find.text('5-A sinf'), findsOneWidget);
    expect(find.text('Dars jadvali · 1-smena'), findsOneWidget);
    // Bugun — chorshanba: 4 ta dars davri (tanaffus yo'q), bo'sh dars ham ko'rinadi.
    expect(find.text('Chorshanba'), findsOneWidget);
    expect(inCell(3, 1, 'Matematika'), findsOneWidget);
    expect(inCell(3, 1, 'Aliyeva Zuhra'), findsOneWidget, reason: "avtomatik aniqlangan o'qituvchi");
    expect(inCell(3, 2, 'Ingliz tili'), findsOneWidget);
    expect(inCell(3, 2, 'Ergasheva Lola${_dot}204${_nb}xona'), findsOneWidget);
    expect(inCell(3, 3, 'Qodirov Anvar'), findsOneWidget);
    expect(inCell(3, 4, "Bo'sh dars"), findsOneWidget);
    expect(find.byKey(const Key('timetable.saveBar')), findsNothing);
    expect(
      find.descendant(of: find.byKey(const Key('timetable.day.1')), matching: find.text('2${_nb}dars')),
      findsOneWidget,
    );

    await tapKey(tester, 'timetable.day.1');
    expect(find.text('Dushanba'), findsOneWidget);
    expect(inCell(1, 2, 'Ingliz tili'), findsOneWidget);
    expect(server.count('GET', timetablePath('c-5a')), 1);
  });

  testWidgets("plitka faqat `timetable.manage` bilan: direktorda yo'q bo'lsa — panel izohi eskicha", (tester) async {
    await openManage(tester, timetableServer(role: 'DIRECTOR'));

    expect(find.byKey(const Key('manage.tile.timetable'), skipOffstage: false), findsNothing);
    await scrollTo(tester, find.byKey(const Key('manage.panelOnly')));
    expect(find.text('Jadval, import va sozlamalar — Maktab panelida.'), findsOneWidget);
  });

  testWidgets("direktorga ruxsat berilsa — plitka ko'rinadi", (tester) async {
    await openManage(
      tester,
      timetableServer(role: 'DIRECTOR', permissions: [...leaderPermissions('DIRECTOR'), 'timetable.manage']),
    );
    expect(find.byKey(const Key('manage.tile.timetable'), skipOffstage: false), findsOneWidget);
  });

  testWidgets("tahrir → qoralama → «Saqlash»: butun hafta PUT, avtomatik o'qituvchi qotirilmaydi", (tester) async {
    final server = timetableServer()
      ..on(
        'PUT',
        timetablePath('c-5a'),
        () => (
          status: 200,
          body: timetableJson(
            lessons: [...defaultLessons(), _physicsLesson()],
            teachingSync: {'created': 1, 'ended': 0},
          ),
        ),
      );
    await openClassTimetable(tester, server);

    // Bo'sh 4-dars: fizika — sinfdagi yagona fizika o'qituvchisi o'zi tanlanadi.
    await tapShown(tester, cellRow(3, 4));
    expect(find.byKey(const Key('lessonEditor')), findsOneWidget);
    expect(find.text('Chorshanba · 4-dars'), findsOneWidget);
    await tapKey(tester, 'lessonEditor.subject.physics');
    expect(find.byKey(const Key('lessonEditor.teacher.st-phys')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('lessonEditor.room')), '305');
    await tester.pump();
    await tapKey(tester, 'lessonEditor.done');

    expect(find.byKey(const Key('lessonEditor')), findsNothing);
    expect(inCell(3, 4, 'Fizika'), findsOneWidget);
    expect(inCell(3, 4, 'Karimov Bekzod${_dot}305${_nb}xona'), findsOneWidget);
    expect(find.byKey(const Key('timetable.cell.3.4.changed')), findsOneWidget);
    expect(find.byKey(const Key('timetable.day.3.mark')), findsOneWidget);
    expect(find.text("1${_nb}ta o'zgarish"), findsOneWidget);

    // 1-dars (avtomatik o'qituvchi): faqat xona — o'qituvchi avtomatik qoladi.
    await tapShown(tester, cellRow(3, 1));
    expect(find.text('Dars yuklamasidan avtomatik aniqlangan.'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('lessonEditor.room')), '101');
    await tester.pump();
    await tapKey(tester, 'lessonEditor.done');
    expect(find.text("2${_nb}ta o'zgarish"), findsOneWidget);
    expect(server.count('PUT', timetablePath('c-5a')), 0, reason: 'qoralama — serverga hali ketmagan');

    await tapKey(tester, 'timetable.save');

    final lessons = server.lastBody('PUT', timetablePath('c-5a'))!['lessons']! as List;
    expect(lessons, hasLength(6));
    expect(lessons[0], {'weekday': 1, 'periodNo': 1, 'subject': 'math', 'teacherStaffId': null});
    expect(lessons[2], {'weekday': 3, 'periodNo': 1, 'subject': 'math', 'room': '101', 'teacherStaffId': null});
    expect(lessons[4], {
      'weekday': 3,
      'periodNo': 3,
      'subject': 'Robototexnika',
      'teacherName': 'Qodirov Anvar',
      'teacherStaffId': null,
    });
    expect(lessons[5], {
      'weekday': 3,
      'periodNo': 4,
      'subject': 'physics',
      'room': '305',
      'teacherName': 'Karimov Bekzod',
      'teacherStaffId': 'st-phys',
    });
    expect(find.text("Jadval saqlandi. Dars yuklamasi: 1${_nb}ta qo'shildi."), findsOneWidget);
    expect(find.byKey(const Key('timetable.saveBar')), findsNothing);
    expect(find.byKey(const Key('timetable.cell.3.4.changed')), findsNothing);
  });

  testWidgets("server 400 → xato katakka bog'lanadi, o'sha kunga o'tadi; tuzatib saqlash", (tester) async {
    final server = timetableServer();
    replySequence(server, 'PUT', timetablePath('c-5a'), [
      () => (
        status: 400,
        body: {
          'statusCode': 400,
          'code': 'VALIDATION',
          'message': 'lessons.2.teacherStaffId: errors.form.invalidTeacher',
        },
      ),
      () => (status: 200, body: timetableJson()),
    ]);
    await openClassTimetable(tester, server);

    await tapKey(tester, 'timetable.day.1');
    await _fillCell(tester, 1, 3, 'physics');
    await tapKey(tester, 'timetable.day.3');
    await tapKey(tester, 'timetable.save');

    // Dushanba 3-dars (yuborilgan ro'yxatda 3-o'rin) — xato; ekran dushanbaga o'tdi.
    expect(find.text('Dushanba'), findsOneWidget);
    expect(inCell(1, 3, "Bu o'qituvchini tanlab bo'lmaydi"), findsOneWidget);
    expect(find.byKey(const Key('timetable.cell.1.3.error')), findsOneWidget);
    expect(find.byKey(const Key('timetable.errors')), findsOneWidget);
    expect(find.byKey(const Key('timetable.day.1.mark')), findsOneWidget);
    expect(find.text("Ba'zi darslarda xato bor — belgilangan kataklarni tuzating."), findsOneWidget);
    expect(find.text("1${_nb}ta o'zgarish"), findsOneWidget, reason: 'qoralama saqlanib qoldi');

    // Tuzatish: o'qituvchi — avtomatik.
    await tapShown(tester, cellRow(1, 3));
    await tapKey(tester, 'lessonEditor.teacher.auto');
    await tapKey(tester, 'lessonEditor.done');
    expect(find.byKey(const Key('timetable.errors')), findsNothing);
    await tapKey(tester, 'timetable.save');

    final lessons = server.lastBody('PUT', timetablePath('c-5a'))!['lessons']! as List;
    expect(lessons[2], {'weekday': 1, 'periodNo': 3, 'subject': 'physics', 'teacherStaffId': null});
    expect(find.text('Jadval saqlandi'), findsOneWidget);
    expect(server.count('PUT', timetablePath('c-5a')), 2);
  });

  testWidgets('«Kunni nusxalash»: ogohlantirish, faqat qoralamada; «Bekor qilish» — tasdiq bilan qaytaradi', (
    tester,
  ) async {
    final server = timetableServer();
    await openClassTimetable(tester, server);

    await tapKey(tester, 'timetable.day.1');
    await tapKey(tester, 'timetable.copyDay');
    expect(find.byKey(const Key('copyDay')), findsOneWidget);
    expect(find.byKey(const Key('copyDay.to.1')), findsNothing, reason: "manba kunining o'zi yo'q");
    await tapKey(tester, 'copyDay.to.5');
    expect(find.byKey(const Key('copyDay.warning')), findsNothing, reason: "juma bo'sh");
    await tapKey(tester, 'copyDay.to.3');
    expect(
      find.text('Chorshanba kunidagi 1${_nb}ta dars almashadi. Saqlamaguningizcha qaytarish mumkin.'),
      findsOneWidget,
    );
    await tapKey(tester, 'copyDay.confirm');

    expect(find.text('Chorshanba'), findsOneWidget);
    expect(inCell(3, 3, "Bo'sh dars"), findsOneWidget);
    expect(inCell(3, 3, "O'chirildi — saqlang"), findsOneWidget);
    expect(find.text("1${_nb}ta o'zgarish"), findsOneWidget);
    expect(server.count('PUT', timetablePath('c-5a')), 0);

    await tapKey(tester, 'timetable.discard');
    expect(find.byKey(const Key('timetable.discard.sheet')), findsOneWidget);
    await tapKey(tester, 'timetable.discard.confirm');
    expect(find.byKey(const Key('timetable.saveBar')), findsNothing);
    expect(inCell(3, 3, 'Robototexnika'), findsOneWidget);
  });

  testWidgets("«Darsni o'chirish» va saqlanmagan o'zgarish bilan chiqish — tasdiq", (tester) async {
    final server = timetableServer();
    await openClassTimetable(tester, server);

    await tapShown(tester, cellRow(3, 3));
    await tapKey(tester, 'lessonEditor.clear');
    expect(inCell(3, 3, "Bo'sh dars"), findsOneWidget);

    await goBack(tester);
    expect(find.byKey(const Key('timetable.leave.sheet')), findsOneWidget);
    await tapKey(tester, 'timetable.leave.cancel');
    expect(find.byType(ClassTimetablePage), findsOneWidget);
    expect(find.text("1${_nb}ta o'zgarish"), findsOneWidget);

    await goBack(tester);
    await tapKey(tester, 'timetable.leave.confirm');
    expect(find.byType(ClassTimetablePage), findsNothing);
    expect(find.byType(TimetableClassesPage), findsOneWidget);
    expect(server.count('PUT', timetablePath('c-5a')), 0);
  });

  testWidgets('jadval yuklanmasa — xabar va «Qayta urinish»', (tester) async {
    final server = timetableServer()..on('GET', timetablePath('c-5a'), () => FakeServer.error(404, 'NOT_FOUND'));
    await openClassTimetable(tester, server);

    expect(find.byKey(const Key('timetable.error')), findsOneWidget);
    server.on('GET', timetablePath('c-5a'), () => (status: 200, body: timetableJson()));
    await tapKey(tester, 'timetable.retry');
    expect(inCell(3, 1, 'Matematika'), findsOneWidget);
  });
}
