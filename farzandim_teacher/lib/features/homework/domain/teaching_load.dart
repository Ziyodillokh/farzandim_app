// «Mening sinflarim va fanlarim» (`GET /school/me/teaching`, TZ U20): uy ishi formasi sinf va fanni shu ro'yxatdan
// tanlaydi. 1–4-sinfga maktab yozma uy ishini yoqmagan bo'lsa — «Berish» ko'rsatilmaydi (server baribir 403 qaytaradi).

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Boshlang'ich sinflar (server `PRIMARY_MAX_GRADE`).
const primaryMaxGrade = 4;

/// Fanlar katalogi — server `SchoolSubjectKey` tartibida.
const schoolSubjectKeys = [
  'PRIMARY',
  'NATIVE',
  'LITERATURE',
  'UZBEK',
  'RUSSIAN',
  'ENGLISH',
  'FOREIGN_OTHER',
  'MATH',
  'ALGEBRA',
  'GEOMETRY',
  'PHYSICS',
  'CHEMISTRY',
  'BIOLOGY',
  'GEOGRAPHY',
  'HISTORY',
  'LAW',
  'EDUCATION',
  'INFORMATICS',
  'TECHNOLOGY',
  'MUSIC',
  'ART',
  'DRAWING',
  'PHYSICAL_EDUCATION',
  'DEFENSE',
  'ECONOMICS',
  'OTHER',
];

/// Tanlangan sinflarning HAR BIRIDA berish mumkin bo'lgan fanlar (server `assertSubject` bilan bir xil): avval
/// yuklamadagi fanlar, so'ng (istalgan fan mumkin bo'lsa) katalogning qolgani — katalog tartibida, takrorsiz.
List<String> subjectOptions(List<TeachingClass> classes) {
  if (classes.isEmpty) return const [];
  bool allowedEverywhere(String subject) => classes.every((c) => c.anySubject || c.subjects.contains(subject));
  final own = schoolSubjectKeys.where((s) => classes.any((c) => c.subjects.contains(s))).toList();
  final rest = schoolSubjectKeys.where((s) => !own.contains(s));
  return List.unmodifiable([...own, ...rest].where(allowedEverywhere));
}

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
