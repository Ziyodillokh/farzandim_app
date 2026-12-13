// «Dars jadvali» testlari uchun: server javob namunalari (backend shakli — `classes.service.ts` `toRow`,
// `timetable.service.ts` `view`, `substitutions.service.ts` `toView`, `/school/me/week` shartnomasi) va soxta server.
// Bugun — 2026-12-09, chorshanba (`testNow`).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../attendance/support.dart';
import '../leader/manage_support.dart';
import '../leader/support.dart';

const classesPath = '/school/classes';
const customSubjectsPath = '/school/custom-subjects';
const substitutionsPath = '/school/timetable/substitutions';
const myWeekPath = '/school/me/week';

String timetablePath(String classId) => '/school/timetable/classes/$classId';
String substitutionPath(String id) => '$substitutionsPath/$id';

/// Zavuch ruxsatlari (server `ACADEMIC_DEPUTY` to'plami taxmini): jadval, yuklama, sinflar, xodimlar ro'yxati.
const zavuchPermissions = [
  'dashboard.view',
  'classes.view',
  'students.view',
  'attendance.view',
  'messages.view',
  'messages.sendClass',
  'staff.view',
  'reports.view',
  'timetable.manage',
  'teaching.manage',
];

Map<String, Object?> classJson(String id, String name, {int? grade, String shift = '1-smena', String? homeroom}) => {
  'id': id,
  'grade': grade ?? int.parse(name.split('-').first),
  'letter': name.split('-').last,
  'name': name,
  'shiftId': 'sh1',
  'homeroomStaffId': null,
  'room': '',
  'size': 28,
  'shiftName': shift,
  'homeroomName': homeroom,
  'linkedRate': 80,
  'phoneRate': 70,
};

List<Map<String, Object?>> classesJson() => [
  classJson('c-5a', '5-A', homeroom: 'Tosheva Malika'),
  classJson('c-5b', '5-B'),
  classJson('c-6a', '6-A'),
  classJson('c-11a', '11-A'),
];

Map<String, Object?> periodJson(int no, String start, String end, {bool lesson = true}) => {
  'no': no,
  'start': start,
  'end': end,
  'kind': lesson ? 'LESSON' : 'BREAK',
};

Map<String, Object?> lessonJson(
  String id,
  int weekday,
  int periodNo,
  String subject, {
  String? room,
  String? teacherName,
  TeacherRef? teacher,
}) => {
  'id': id,
  'weekday': weekday,
  'periodNo': periodNo,
  'subject': subject,
  'room': room,
  'teacherName': teacherName,
  'teacher': teacher == null
      ? null
      : {'staffId': teacher.staffId, 'fullName': teacher.fullName, 'source': teacher.pinned ? 'PINNED' : 'AUTO'},
};

typedef TeacherRef = ({String staffId, String fullName, bool pinned});

const TeacherRef mathTeacher = (staffId: 'st-math', fullName: 'Aliyeva Zuhra', pinned: false);
const TeacherRef englishTeacher = (staffId: 'st-eng', fullName: 'Ergasheva Lola', pinned: true);

/// 5-A: dushanba–shanba, 4 dars (2-darsdan keyin tanaffus). Dushanba: matematika (avtomatik o'qituvchi), ingliz tili
/// (qotirilgan, 204-xona). Chorshanba: matematika, ingliz tili, «Robototexnika» (import qilingan ism). Sinf
/// o'qituvchilari: matematika, ingliz tili, fizika (+ «Robototexnika»).
List<Map<String, Object?>> defaultLessons() => [
  lessonJson('l1', 1, 1, 'math', teacher: mathTeacher),
  lessonJson('l2', 1, 2, 'english', room: '204', teacherName: 'Ergasheva Lola', teacher: englishTeacher),
  lessonJson('l3', 3, 1, 'math', teacher: mathTeacher),
  lessonJson('l4', 3, 2, 'english', room: '204', teacherName: 'Ergasheva Lola', teacher: englishTeacher),
  lessonJson('l5', 3, 3, 'Robototexnika', teacherName: 'Qodirov Anvar'),
];

Map<String, Object?> timetableJson({
  String classId = 'c-5a',
  List<Map<String, Object?>>? lessons,
  List<int> weekdays = const [1, 2, 3, 4, 5, 6],
  Map<String, Object?>? teachingSync,
}) => {
  'classId': classId,
  'shift': {
    'id': 'sh1',
    'name': '1-smena',
    'weekdays': weekdays,
    'periods': [
      periodJson(1, '08:00', '08:45'),
      periodJson(2, '08:55', '09:40'),
      periodJson(3, '09:40', '10:00', lesson: false),
      periodJson(3, '10:00', '10:45'),
      periodJson(4, '10:55', '11:40'),
    ],
  },
  'lessons': lessons ?? defaultLessons(),
  'teachers': [
    {
      'staffId': 'st-math',
      'fullName': 'Aliyeva Zuhra',
      'subjects': ['MATH'],
      'customSubjects': <String>[],
    },
    {
      'staffId': 'st-eng',
      'fullName': 'Ergasheva Lola',
      'subjects': ['ENGLISH'],
      'customSubjects': <String>[],
    },
    {
      'staffId': 'st-phys',
      'fullName': 'Karimov Bekzod',
      'subjects': ['PHYSICS'],
      'customSubjects': ['Robototexnika'],
    },
  ],
  'teachingSync': ?teachingSync,
};

Map<String, Object?> substitutionJson(
  String id, {
  String date = '2026-12-10',
  int periodNo = 1,
  String? subject = 'math',
  String staffId = 'st-hr',
  String staffName = 'Tosheva Malika',
}) => {
  'id': id,
  'classId': 'c-5a',
  'className': '5-A',
  'date': date,
  'periodNo': periodNo,
  'subject': subject,
  'staffId': staffId,
  'staffName': staffName,
};

Map<String, Object?> substitutionsJson({List<Map<String, Object?>>? items}) => {
  'items': items ?? [substitutionJson('sub-1')],
  'staff': [
    {'staffId': 'st-hr', 'fullName': 'Tosheva Malika'},
    {'staffId': 'st-phys', 'fullName': 'Karimov Bekzod'},
    {'staffId': 'st-adm', 'fullName': 'Raximov Jasur'},
  ],
};

/// Rahbar (sukut — zavuch) uchun hamma javob tayyor.
RecordingServer timetableServer({String role = 'ACADEMIC_DEPUTY', List<String>? permissions}) {
  final server = manageServer(role: role)
    ..on(
      'GET',
      mePath,
      () => (
        status: 200,
        body: manageMe(role: role, permissions: permissions ?? (role == 'ACADEMIC_DEPUTY' ? zavuchPermissions : null)),
      ),
    )
    ..on('GET', classesPath, () => (status: 200, body: classesJson()))
    ..on('GET', timetablePath('c-5a'), () => (status: 200, body: timetableJson()))
    ..on(
      'GET',
      customSubjectsPath,
      () => (
        status: 200,
        body: [
          {'id': 'cs-1', 'name': 'Robototexnika'},
          {'id': 'cs-2', 'name': 'Shaxmat'},
        ],
      ),
    )
    ..on('GET', substitutionsPath, () => (status: 200, body: substitutionsJson()));
  return server;
}

/// «Boshqaruv» → «Dars jadvali» → 5-A.
Future<void> openClassTimetable(WidgetTester tester, RecordingServer server) async {
  await openManage(tester, server);
  await tapKey(tester, 'manage.tile.timetable');
  await tapKey(tester, 'timetableClasses.class.c-5a');
}

/// Jadval qatori (kun, dars).
Finder cellRow(int weekday, int periodNo) => find.byKey(Key('timetable.cell.$weekday.$periodNo'));

/// Qator ichidagi yozuv.
Finder inCell(int weekday, int periodNo, String text) =>
    find.descendant(of: cellRow(weekday, periodNo), matching: find.text(text));

// ─── «Haftalik jadval» ────────────────────────────────────────────────

Map<String, Object?> weekLessonJson(
  int periodNo,
  String className,
  String subject, {
  String start = '08:00',
  String end = '08:45',
  String? room,
  bool substitute = false,
}) => {
  'lessonId': 'wl-$periodNo-$className',
  'classId': 'c-${className.toLowerCase().replaceAll('-', '')}',
  'className': className,
  'subject': subject,
  'room': room,
  'periodNo': periodNo,
  'start': start,
  'end': end,
  'substitute': substitute,
};

Map<String, Object?> weekDayJson(String date, int weekday, {String? holiday, List<Map<String, Object?>>? lessons}) => {
  'date': date,
  'weekday': weekday,
  'holiday': holiday,
  'lessons': lessons ?? const <Map<String, Object?>>[],
};

/// 7–12-dekabr: dushanba — 2 dars, chorshanba (bugun) — hozirgi va keyingi dars + o'rinbosarlik, payshanba — bayram.
Map<String, Object?> thisWeekJson() => {
  'weekStart': '2026-12-07',
  'days': [
    weekDayJson(
      '2026-12-07',
      1,
      lessons: [
        weekLessonJson(1, '5-A', 'math', room: '204'),
        weekLessonJson(2, '6-A', 'math'),
      ],
    ),
    weekDayJson('2026-12-08', 2),
    weekDayJson(
      '2026-12-09',
      3,
      lessons: [
        weekLessonJson(1, '5-A', 'math', room: '204'),
        weekLessonJson(2, '7-B', 'Robototexnika', start: '08:55', end: '09:40', substitute: true),
      ],
    ),
    weekDayJson('2026-12-10', 4, holiday: 'Konstitutsiya kuni'),
    weekDayJson('2026-12-11', 5),
    weekDayJson('2026-12-12', 6),
  ],
};

/// 14–19-dekabr: dushanba — 1 dars.
Map<String, Object?> nextWeekJson() => {
  'weekStart': '2026-12-14',
  'days': [
    weekDayJson(
      '2026-12-14',
      1,
      lessons: [weekLessonJson(3, '8-V', 'physics', start: '10:00', end: '10:45')],
    ),
    for (final (index, date) in ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'].indexed)
      weekDayJson(date, index + 2),
  ],
};

/// O'qituvchi (oddiy xodim) serveri: `/school/me/week` sanaga qarab.
RecordingServer weekServer() {
  final server = RecordingServer();
  server.on('GET', myWeekPath, () {
    final date = server.last('GET', myWeekPath)?.uri.queryParameters['date'];
    return (status: 200, body: date != null && date.compareTo('2026-12-14') >= 0 ? nextWeekJson() : thisWeekJson());
  });
  return server;
}
