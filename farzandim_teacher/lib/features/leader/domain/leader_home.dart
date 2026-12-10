// «Maktab» bosh sahifasi (TZ U53, dizayn D03) — `GET /school/leader/home`: bugungi davomat yig'masi va «Diqqat» (eng muhim
// 3 ta ish). Server matn bermaydi — `kind`, `count` va ochiladigan joy uchun id'lar; ilova tarjima qiladi.
// «Ustoz kafolati»: hech bir bandda o'qituvchi ismi yoki faollik soni yo'q; kechikkan yo'qlama — faqat sinf darajasida.

import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Ustuvorlik tartibida (server shu tartibda beradi).
enum AttentionKind { emergency, earlyExitPending, attendanceConflict, rollcallLate }

/// Server `DayCounts` (`present`, `late`, …, `total`). `total` — yig'indidan hisoblanadi.
DayCounts dayCountsFromJson(Map<String, Object?> json) => DayCounts(
  present: json.requireInt('present'),
  late: json.requireInt('late'),
  absent: json.requireInt('absent'),
  leftEarly: json.requireInt('leftEarly'),
  excused: json.requireInt('excused'),
  pending: json.requireInt('pending'),
);

/// Ro'yxat ([key]) — ro'yxat bo'lishi shart, lekin buzilgan element (kerakli maydoni yo'q yoki turi boshqa) yoki
/// [parse] `null` qaytargani tashlab ketiladi: bitta yomon qator butun ekranni «yuklab bo'lmadi» qilmasin.
List<T> lenientList<T extends Object>(
  Map<String, Object?> json,
  String key,
  T? Function(Map<String, Object?> item) parse,
) {
  final value = json[key];
  if (value is! List) throw ProtocolFailure('$key: list expected');
  final items = <T>[];
  for (final element in value) {
    try {
      final item = parse(jsonObject(element, key));
      if (item != null) items.add(item);
    } on ProtocolFailure catch (failure) {
      // Server matni va shaxsiy ma'lumot jurnalga yozilmaydi — faqat maydon nomi.
      debugPrint('ustoz: $key item skipped — ${failure.detail}');
    }
  }
  return List.unmodifiable(items);
}

/// Kelganlar ulushi belgilanganlardan (server `attendedRate`); hech kim belgilanmagan — `null` (0% emas).
int? attendedRate(DayCounts counts) {
  final decided = counts.total - counts.pending;
  return decided <= 0 ? null : (counts.came * 100 / decided).round();
}

@immutable
final class AttentionItem {
  const AttentionItem({required this.kind, required this.count, required this.ids, required this.classIds});

  final AttentionKind kind;

  /// Haqiqiy son (`ids` — ko'pi bilan 20 ta).
  final int count;
  final List<String> ids;

  /// Tegishli sinflar (takrorsiz). Favqulodda rejim butun maktabda — bo'sh.
  final List<String> classIds;

  /// Noma'lum tur (yangi server, eski ilova) — `null`: band ko'rsatilmaydi.
  static AttentionItem? fromJson(Map<String, Object?> json) {
    final kind = enumFromWire(AttentionKind.values, json['kind']);
    if (kind == null) return null;
    return AttentionItem(
      kind: kind,
      count: json.requireInt('count'),
      ids: json.stringList('ids'),
      classIds: json.stringList('classIds'),
    );
  }
}

/// «+1,2%» (D03): bugungi kelganlar foizi minus oldingi o'quv kunining XUDDI SHU SOATDAGI foizi (server hisoblaydi —
/// kechagi holat o'sha soatda qanday bo'lgan bo'lsa, keyingi tuzatishlarsiz).
@immutable
final class AttendanceTrend {
  const AttendanceTrend({required this.previousDate, required this.delta});

  /// Yo'q, `null` yoki buzilgan — `null`: belgi chiqmaydi, asosiy foiz baribir ko'rinadi.
  static AttendanceTrend? tryParse(Object? value) {
    if (value is! Map) return null;
    final delta = value['delta'];
    final previousDate = value['previousDate'];
    if (delta is! num || !delta.isFinite || previousDate is! String || previousDate.isEmpty) return null;
    return AttendanceTrend(previousDate: previousDate, delta: delta.toDouble());
  }

  /// Taqqoslangan o'quv kuni, `YYYY-MM-DD` (dushanbada — odatda shanba).
  final String previousDate;

  /// Foiz punkti, bir kasr xonasigacha (`-3.3`).
  final double delta;
}

/// Maktabda hozir: hisoblagichlar, kelganlar foizi va oldingi o'quv kuniga nisbatan o'zgarish.
@immutable
final class SchoolAttendanceNow {
  const SchoolAttendanceNow({required this.counts, required this.rate, this.trend});

  factory SchoolAttendanceNow.fromJson(Map<String, Object?> json) => SchoolAttendanceNow(
    counts: dayCountsFromJson(json.requireObject('counts')),
    rate: json.optionalInt('rate'),
    trend: AttendanceTrend.tryParse(json['trend']),
  );

  final DayCounts counts;

  /// `null` — bugun hali hech kim belgilanmagan.
  final int? rate;

  /// `null` — taqqoslab bo'lmaydi (bugun yoki o'sha kuni shu soatda hech kim belgilanmagan; eski server).
  final AttendanceTrend? trend;
}

@immutable
final class LeaderHome {
  const LeaderHome({
    required this.generatedAt,
    required this.date,
    required this.schoolDay,
    required this.attention,
    this.attendance,
  });

  factory LeaderHome.fromJson(Map<String, Object?> json) {
    final attendance = json['attendance'];
    return LeaderHome(
      generatedAt: json.requireDateTime('generatedAt'),
      date: json.requireString('date'),
      schoolDay: json.requireBool('schoolDay'),
      attendance: attendance == null ? null : SchoolAttendanceNow.fromJson(jsonObject(attendance, 'attendance')),
      attention: lenientList(json, 'attention', AttentionItem.fromJson),
    );
  }

  /// Javob yig'ilgan payt — internet bo'lmasa «ma'lumot 10:13 holatida».
  final DateTime generatedAt;

  /// Toshkent kuni, `YYYY-MM-DD`.
  final String date;

  /// Bugun birorta sinfda dars bormi.
  final bool schoolDay;

  /// `null` — davomatni ko'rish huquqi yo'q.
  final SchoolAttendanceNow? attendance;

  /// Ko'pi bilan 3 ta, ustuvorlik tartibida; bo'sh — «Hammasi joyida».
  final List<AttentionItem> attention;
}
