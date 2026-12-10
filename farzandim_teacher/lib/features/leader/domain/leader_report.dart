// Rahbar «Hisobotlar»i (TZ U61, dizayn D17): hafta / oy / chorak — davomat, e'tibor talab sinflar va kayfiyat (faqat
// maktab bo'yicha umumiy). Shakl — backend `leader-reports.service.ts`. «Ustoz kafolati»: hisobotda o'qituvchi yo'q —
// faqat sinf va maktab darajasi. Kayfiyat 10 dan kam javobda server tomonidan yashiriladi (raqamlar `null`).

import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum ReportPeriod {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  week('WEEK'),
  month('MONTH'),
  quarter('QUARTER');
  // dart format on

  const ReportPeriod(this.wire);

  final String wire;
}

/// Hafta kuni bo'yicha o'rtacha davomat (1 — dushanba).
typedef WeekdayRate = ({int weekday, int rate});

@immutable
final class ReportAttendance {
  const ReportAttendance({
    required this.rate,
    required this.late,
    required this.absent,
    required this.excused,
    required this.byWeekday,
  });

  factory ReportAttendance.fromJson(Map<String, Object?> json) => ReportAttendance(
    rate: json.requireInt('rate'),
    late: json.optionalInt('late') ?? 0,
    absent: json.optionalInt('absent') ?? 0,
    excused: json.optionalInt('excused') ?? 0,
    byWeekday: lenientList<WeekdayRate>(
      json,
      'byWeekday',
      (day) => (weekday: day.requireInt('weekday'), rate: day.requireInt('rate')),
    ),
  );

  final int rate;
  final int late;
  final int absent;
  final int excused;
  final List<WeekdayRate> byWeekday;

  /// Davrda birorta davomat yozuvi yo'q (bayram, ta'til) — foiz ma'nosiz.
  bool get isEmpty => byWeekday.isEmpty;
}

enum AttentionReason { lowAttendance, lowParentLink }

/// E'tibor talab sinf: davomati past yoki ota-onalari kam ulangan (server tanlaydi, ko'pi bilan 5 ta).
@immutable
final class AttentionClass {
  const AttentionClass({
    required this.classId,
    required this.className,
    required this.attendanceRate,
    required this.reasons,
    this.parentLinkRate,
  });

  static AttentionClass? fromJson(Map<String, Object?> json) {
    final reasons = <AttentionReason>[
      for (final reason in json['reasons'] is List ? json['reasons']! as List : const <Object?>[])
        if (reason == 'LOW_ATTENDANCE')
          AttentionReason.lowAttendance
        else if (reason == 'LOW_PARENT_LINK')
          AttentionReason.lowParentLink,
    ];
    return AttentionClass(
      classId: json.requireString('classId'),
      className: json.optionalString('className') ?? '',
      attendanceRate: json.requireInt('attendanceRate'),
      parentLinkRate: json.optionalInt('parentLinkRate'),
      reasons: List.unmodifiable(reasons),
    );
  }

  final String classId;
  final String className;
  final int attendanceRate;
  final int? parentLinkRate;
  final List<AttentionReason> reasons;
}

/// Kayfiyat — faqat umumiy. 10 dan kam javobda server [respondents], [participation] va [wellbeing] ni `null` beradi.
@immutable
final class ReportCare {
  const ReportCare({required this.surveys, this.respondents, this.participation, this.wellbeing});

  factory ReportCare.fromJson(Map<String, Object?> json) => ReportCare(
    surveys: json.optionalInt('surveys') ?? 0,
    respondents: json.optionalInt('respondents'),
    participation: json.optionalInt('participation'),
    wellbeing: json.optionalInt('wellbeing'),
  );

  final int surveys;
  final int? respondents;
  final int? participation;

  /// 0–100, yuqori — yaxshi.
  final int? wellbeing;

  /// Javoblar kam — ko'rsatkich ko'rsatilmaydi.
  bool get tooFewAnswers => surveys > 0 && respondents == null;
}

@immutable
final class LeaderReport {
  const LeaderReport({
    required this.period,
    required this.first,
    required this.last,
    required this.schoolDays,
    required this.generatedAt,
    required this.attentionClasses,
    this.quarterNo,
    this.until,
    this.attendance,
    this.care,
  });

  factory LeaderReport.fromJson(Map<String, Object?> json, ReportPeriod requested) => LeaderReport(
    period: ReportPeriod.values.firstWhere((p) => p.wire == json['period'], orElse: () => requested),
    first: json.requireString('first'),
    last: json.requireString('last'),
    quarterNo: json.optionalInt('quarterNo'),
    until: json.optionalString('until'),
    schoolDays: json.optionalInt('schoolDays') ?? 0,
    generatedAt: json.requireDateTime('generatedAt'),
    attendance: json['attendance'] == null ? null : ReportAttendance.fromJson(json.requireObject('attendance')),
    care: json['care'] == null ? null : ReportCare.fromJson(json.requireObject('care')),
    attentionClasses: json['attentionClasses'] == null
        ? const []
        : lenientList(json, 'attentionClasses', AttentionClass.fromJson),
  );

  final ReportPeriod period;

  /// Davr chegaralari, `YYYY-MM-DD`.
  final String first;
  final String last;

  /// O'quv choragi raqami (maktab choragidan olinganda).
  final int? quarterNo;

  /// Hisob shu kungacha (kecha yoki davr oxiri); `null` — davrda hali yakunlangan kun yo'q.
  final String? until;
  final int schoolDays;
  final DateTime generatedAt;

  /// `null` — davomat vakolatga kirmaydi.
  final ReportAttendance? attendance;
  final ReportCare? care;
  final List<AttentionClass> attentionClasses;
}
