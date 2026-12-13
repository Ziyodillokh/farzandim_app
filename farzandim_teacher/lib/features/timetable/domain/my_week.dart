// O'qituvchining haftalik jadvali — `GET /school/me/week?date=YYYY-MM-DD` (har qanday xodim): dushanbadan boshlab
// kunlar, bayram nomi va shu kungi o'z darslari (o'rinbosarlik darslari — `substitute: true`).

import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

@immutable
final class WeekLesson {
  const WeekLesson({
    required this.classId,
    required this.className,
    required this.subject,
    required this.periodNo,
    required this.start,
    required this.end,
    this.lessonId,
    this.room,
    this.substitute = false,
  });

  factory WeekLesson.fromJson(Map<String, Object?> json) => WeekLesson(
    lessonId: json.optionalString('lessonId'),
    classId: json.requireString('classId'),
    className: json.requireString('className'),
    subject: json.requireString('subject'),
    room: json.optionalString('room'),
    periodNo: json.requireInt('periodNo'),
    start: json.requireString('start'),
    end: json.requireString('end'),
    substitute: json['substitute'] == true,
  );

  final String? lessonId;
  final String classId;
  final String className;

  /// Jadval matni (Growth kaliti yoki fan nomi) — ekranda `timetableSubjectLabel` bilan.
  final String subject;
  final String? room;
  final int periodNo;
  final String start;
  final String end;

  /// Boshqa o'qituvchining o'rniga.
  final bool substitute;
}

/// Boshlanish vaqti bo'yicha (ikki smenada bir xil dars raqami bo'lishi mumkin), keyin raqam.
int _byTime(WeekLesson a, WeekLesson b) {
  final byStart = a.start.compareTo(b.start);
  return byStart != 0 ? byStart : a.periodNo.compareTo(b.periodNo);
}

@immutable
final class WeekDay {
  const WeekDay({required this.date, required this.weekday, required this.lessons, this.holiday});

  factory WeekDay.fromJson(Map<String, Object?> json) {
    final lessons = lenientList(json, 'lessons', WeekLesson.fromJson).toList()..sort(_byTime);
    return WeekDay(
      date: json.requireString('date'),
      weekday: json.requireInt('weekday'),
      holiday: json.optionalString('holiday'),
      lessons: List.unmodifiable(lessons),
    );
  }

  /// `YYYY-MM-DD`.
  final String date;

  /// ISO: dushanba — 1.
  final int weekday;

  /// Bayram nomi; `null` — o'quv kuni.
  final String? holiday;
  final List<WeekLesson> lessons;
}

@immutable
final class MyWeek {
  const MyWeek({required this.weekStart, required this.days});

  factory MyWeek.fromJson(Map<String, Object?> json) => MyWeek(
    weekStart: json.requireString('weekStart'),
    days: lenientList(json, 'days', WeekDay.fromJson),
  );

  /// Dushanba, `YYYY-MM-DD`.
  final String weekStart;
  final List<WeekDay> days;

  WeekDay? day(String date) => days.where((day) => day.date == date).firstOrNull;
}
