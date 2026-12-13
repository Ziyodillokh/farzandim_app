// Dars o'rinbosarlari (TZ U37): `GET /school/timetable/substitutions?classId=` → `{ items, staff }`
// (`substitutions.service.ts`). Bugundan boshlab tayinlanganlar va o'rinbosar bo'la oladigan xodimlar.

import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// O'rinbosarni bugundan shuncha kun oldinga tayinlash mumkin (server `SUBSTITUTION_DAYS_AHEAD`).
const int substitutionDaysAhead = 60;

@immutable
final class Substitution {
  const Substitution({
    required this.id,
    required this.classId,
    required this.className,
    required this.date,
    required this.periodNo,
    required this.staffId,
    required this.staffName,
    this.subject,
  });

  factory Substitution.fromJson(Map<String, Object?> json) => Substitution(
    id: json.requireString('id'),
    classId: json.requireString('classId'),
    className: json['className'] is String ? json['className']! as String : '',
    date: json.requireString('date'),
    periodNo: json.requireInt('periodNo'),
    subject: json.optionalString('subject'),
    staffId: json.requireString('staffId'),
    staffName: json.requireString('staffName'),
  );

  final String id;
  final String classId;
  final String className;

  /// Toshkent kuni, `YYYY-MM-DD`.
  final String date;
  final int periodNo;

  /// Jadvaldagi fan (dars o'chirilgan bo'lsa — `null`).
  final String? subject;
  final String staffId;
  final String staffName;
}

/// O'rinbosar bo'la oladigan xodim (o'qituvchi, sinf rahbari, rahbariyat, navbatchi).
typedef SubstituteOption = ({String staffId, String fullName});

@immutable
final class SubstitutionBoard {
  const SubstitutionBoard({required this.items, required this.staff});

  factory SubstitutionBoard.fromJson(Map<String, Object?> json) => SubstitutionBoard(
    items: lenientList(json, 'items', Substitution.fromJson),
    staff: json['staff'] is List
        ? lenientList<SubstituteOption>(
            json,
            'staff',
            (item) => (staffId: item.requireString('staffId'), fullName: item.requireString('fullName')),
          )
        : const [],
  );

  /// Sana va dars raqami bo'yicha (server tartibi).
  final List<Substitution> items;
  final List<SubstituteOption> staff;

  /// Shu sanada o'rinbosari bor dars raqamlari.
  Set<int> takenPeriods(String date) => {
    for (final item in items)
      if (item.date == date) item.periodNo,
  };
}
