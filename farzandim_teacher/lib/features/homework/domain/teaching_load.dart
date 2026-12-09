// «Mening sinflarim va fanlarim» (`GET /school/me/teaching`, TZ U20): uy ishi formasi sinf va fanni shu ro'yxatdan
// tanlaydi. 1–4-sinfga maktab yozma uy ishini yoqmagan bo'lsa — «Berish» ko'rsatilmaydi (server baribir 403 qaytaradi).

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Boshlang'ich sinflar (server `PRIMARY_MAX_GRADE`).
const primaryMaxGrade = 4;

@immutable
final class TeachingClass {
  const TeachingClass({
    required this.classId,
    required this.className,
    required this.grade,
    required this.subjects,
    required this.homeroom,
    required this.anySubject,
  });

  factory TeachingClass.fromJson(Map<String, Object?> json) => TeachingClass(
    classId: json.requireString('classId'),
    className: json.requireString('className'),
    grade: json.requireInt('grade'),
    subjects: json.stringList('subjects'),
    homeroom: json.requireBool('homeroom'),
    anySubject: json.requireBool('anySubject'),
  );

  final String classId;
  final String className;
  final int grade;

  /// Dars yuklamasidagi fanlar (`SubjectKey`).
  final List<String> subjects;
  final bool homeroom;

  /// Istalgan fan berilishi mumkin (rahbarlik sinfi va hokazo) — forma to'liq fanlar ro'yxatini ko'rsatadi.
  final bool anySubject;

  bool get isPrimary => grade <= primaryMaxGrade;
}

@immutable
final class TeachingLoad {
  const TeachingLoad({required this.primaryHomework, required this.items});

  factory TeachingLoad.fromJson(Map<String, Object?> json) => TeachingLoad(
    primaryHomework: json.requireBool('primaryHomework'),
    items: json.requireList('items', TeachingClass.fromJson),
  );

  /// Maktab 1–4-sinflarda yozma uy ishini yoqqanmi.
  final bool primaryHomework;
  final List<TeachingClass> items;

  /// Uy ishi berish mumkin bo'lgan sinflar.
  List<TeachingClass> get assignable => List.unmodifiable(items.where((c) => primaryHomework || !c.isPrimary));

  /// «Berish» tugmasi shu sinf uchun ko'rinadimi (ro'yxatda yo'q sinf — yo'q).
  bool canAssign(String classId) => assignable.any((c) => c.classId == classId);
}
