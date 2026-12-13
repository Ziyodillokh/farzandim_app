// Sinf dars jadvali (rahbar «Dars jadvali») — server ko'rinishi: `GET /school/timetable/classes/:classId`
// (`timetable.service.ts` → `view`), sinflar ro'yxati (`GET /school/classes`) va maktab fanlari
// (`GET /school/custom-subjects`). Buzuq qator tashlanadi (ro'yxat ochilaveradi), asosiy maydonlar — qat'iy.

import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Hafta kunlari (ISO): dushanba — 1. Smena kunlari berilmasa — dushanba–shanba.
const List<int> defaultSchoolWeekdays = [1, 2, 3, 4, 5, 6];

/// Qo'ng'iroq jadvalidagi davr (`kind`: `LESSON` yoki `BREAK`).
@immutable
final class BellPeriod {
  const BellPeriod({required this.no, required this.start, required this.end, required this.isLesson});

  factory BellPeriod.fromJson(Map<String, Object?> json) => BellPeriod(
    no: json.requireInt('no'),
    start: json.requireString('start'),
    end: json.requireString('end'),
    isLesson: json['kind'] == 'LESSON',
  );

  final int no;
  final String start;
  final String end;
  final bool isLesson;
}

/// Sinf smenasi: o'quv kunlari va qo'ng'iroq jadvali.
@immutable
final class ShiftInfo {
  ShiftInfo({required this.id, required this.name, required List<int> weekdays, required List<BellPeriod> periods})
    : weekdays = List.unmodifiable(weekdays.toSet().toList()..sort()),
      lessonPeriods = List.unmodifiable(_lessonPeriods(periods));

  factory ShiftInfo.fromJson(Map<String, Object?> json) {
    final days = json['weekdays'];
    final weekdays = days is List
        ? days.whereType<num>().map((day) => day.toInt()).where(_isWeekday).toList()
        : <int>[];
    return ShiftInfo(
      id: json.requireString('id'),
      name: json['name'] is String ? json['name']! as String : '',
      weekdays: weekdays.isEmpty ? defaultSchoolWeekdays : weekdays,
      periods: json['periods'] is List ? lenientList(json, 'periods', BellPeriod.fromJson) : const [],
    );
  }

  final String id;
  final String name;

  /// O'quv kunlari, tartiblangan (1–7).
  final List<int> weekdays;

  /// Faqat DARS davrlari, raqam bo'yicha, takrorsiz — jadvalga shular qo'yiladi.
  final List<BellPeriod> lessonPeriods;

  List<int> get periodNos => [for (final period in lessonPeriods) period.no];

  BellPeriod? period(int no) => lessonPeriods.where((period) => period.no == no).firstOrNull;

  static bool _isWeekday(int day) => day >= 1 && day <= 7;

  static List<BellPeriod> _lessonPeriods(List<BellPeriod> periods) {
    final byNo = <int, BellPeriod>{};
    for (final period in periods) {
      if (period.isLesson) byNo.putIfAbsent(period.no, () => period);
    }
    return byNo.values.toList()..sort((a, b) => a.no.compareTo(b.no));
  }
}

/// Darsning aniqlangan o'qituvchisi: qo'lda bog'langan (`PINNED`) yoki dars yuklamasidan avtomatik (`AUTO`).
@immutable
final class LessonTeacher {
  const LessonTeacher({required this.staffId, required this.fullName, required this.pinned});

  factory LessonTeacher.fromJson(Map<String, Object?> json) => LessonTeacher(
    staffId: json.requireString('staffId'),
    fullName: json.requireString('fullName'),
    pinned: json['source'] == 'PINNED',
  );

  final String staffId;
  final String fullName;
  final bool pinned;
}

/// Saqlangan dars (jadval katagi).
@immutable
final class SavedLesson {
  const SavedLesson({
    required this.id,
    required this.weekday,
    required this.periodNo,
    required this.subject,
    this.room,
    this.teacherName,
    this.teacher,
  });

  factory SavedLesson.fromJson(Map<String, Object?> json) {
    final teacher = json['teacher'];
    return SavedLesson(
      id: json.requireString('id'),
      weekday: json.requireInt('weekday'),
      periodNo: json.requireInt('periodNo'),
      subject: json.requireString('subject'),
      room: json.optionalString('room'),
      teacherName: json.optionalString('teacherName'),
      teacher: teacher is Map ? LessonTeacher.fromJson(jsonObject(teacher, 'teacher')) : null,
    );
  }

  final String id;
  final int weekday;
  final int periodNo;

  /// Jadval matni: Growth kaliti (`math`), lug'at fanining nomi yoki maktab fani.
  final String subject;
  final String? room;

  /// Qo'lda yozilgan ism (import qilingan jadval) — xodim bog'lanmagan bo'lishi mumkin.
  final String? teacherName;
  final LessonTeacher? teacher;
}

/// Sinfda faol dars yuklamasi bor o'qituvchi (tanlov ro'yxati boshida turadi).
@immutable
final class ClassTeacher {
  const ClassTeacher({
    required this.staffId,
    required this.fullName,
    required this.subjects,
    required this.customSubjects,
  });

  factory ClassTeacher.fromJson(Map<String, Object?> json) => ClassTeacher(
    staffId: json.requireString('staffId'),
    fullName: json.requireString('fullName'),
    subjects: _strings(json['subjects']),
    customSubjects: _strings(json['customSubjects']),
  );

  final String staffId;
  final String fullName;

  /// Lug'at kalitlari (`MATH`, `PRIMARY`, …).
  final List<String> subjects;

  /// Maktabning o'z fanlari nomlari.
  final List<String> customSubjects;
}

@immutable
final class ClassTimetable {
  const ClassTimetable({required this.classId, required this.shift, required this.lessons, required this.teachers});

  factory ClassTimetable.fromJson(Map<String, Object?> json) => ClassTimetable(
    classId: json.requireString('classId'),
    shift: ShiftInfo.fromJson(json.requireObject('shift')),
    lessons: lenientList(json, 'lessons', SavedLesson.fromJson),
    teachers: json['teachers'] is List ? lenientList(json, 'teachers', ClassTeacher.fromJson) : const [],
  );

  final String classId;
  final ShiftInfo shift;
  final List<SavedLesson> lessons;
  final List<ClassTeacher> teachers;

  /// Saqlangan jadvalda shu kun va davrdagi dars.
  SavedLesson? lessonAt(int weekday, int periodNo) =>
      lessons.where((lesson) => lesson.weekday == weekday && lesson.periodNo == periodNo).firstOrNull;
}

/// Saqlashda jadvaldan tuzilgan dars yuklamalari (faqat `teaching.manage` egasiga; boshqalarga — nol).
typedef TeachingSync = ({int created, int ended});

const TeachingSync noTeachingSync = (created: 0, ended: 0);

TeachingSync teachingSyncOf(Object? value) {
  if (value is! Map) return noTeachingSync;
  final json = jsonObject(value, 'teachingSync');
  return (
    created: json['created'] is int ? json['created']! as int : 0,
    ended: json['ended'] is int ? json['ended']! as int : 0,
  );
}

/// Sinflar ro'yxati qatori (`GET /school/classes`).
@immutable
final class SchoolClassItem {
  const SchoolClassItem({
    required this.id,
    required this.name,
    required this.grade,
    required this.shiftName,
    this.homeroomName,
  });

  factory SchoolClassItem.fromJson(Map<String, Object?> json) => SchoolClassItem(
    id: json.requireString('id'),
    name: json.requireString('name'),
    grade: json['grade'] is int ? json['grade']! as int : 0,
    shiftName: json['shiftName'] is String ? json['shiftName']! as String : '',
    homeroomName: json.optionalString('homeroomName'),
  );

  final String id;
  final String name;

  /// 0 — noma'lum (ro'yxat oxirida «Boshqa sinflar»).
  final int grade;
  final String shiftName;
  final String? homeroomName;
}

/// Maktabning o'z fani (`GET /school/custom-subjects`).
@immutable
final class CustomSubject {
  const CustomSubject({required this.id, required this.name});

  factory CustomSubject.fromJson(Map<String, Object?> json) =>
      CustomSubject(id: json.requireString('id'), name: json.requireString('name'));

  final String id;
  final String name;
}

List<String> _strings(Object? value) =>
    value is List ? List.unmodifiable(value.whereType<String>().where((item) => item.isNotEmpty)) : const [];
