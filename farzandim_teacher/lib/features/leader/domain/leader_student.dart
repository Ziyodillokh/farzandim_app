// O'quvchi kartasi (TZ U59, dizayn D15) — `GET /school/leader/students/:id`: o'quvchi kodi, bugungi kirish, kartalar
// (avval faollari) va vasiylar (Parvoz Parents ilovasidami). Chip UID, taklif kodi va o'quvchi tarixi telefonga
// kelmaydi. Kartani bloklash — `POST /school/cards/:id/block` (ilovadagi vasiyga push ketadi).
// Hub yig'masi — `GET /school/leader/students/summary`: o'quvchilar va faol kartasizlar soni.
//
// Ro'yxat — `GET /school/leader/students`: sinf o'quvchilari (`classId`) yoki ism bo'yicha qidiruv (`search`, kamida 2
// belgi; butun maktab ro'yxati yo'q). Qatorda faqat ism, sinf va faol karta bor-yo'qligi.

import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart' show GuardianRelation;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Server `SchoolCardStatus`. Noma'lum qiymat — bloklangan deb olinadi (karta ishlamaydi deb ko'rsatish xavfsizroq).
enum CardStatus { active, lost, blocked }

/// Bloklash sababi (D15) — bir bosishda. «Singan» serverda `BLOCKED` + izoh.
enum CardBlockChoice {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  lost('LOST', null),
  broken('BLOCKED', 'Singan'),
  other('BLOCKED', null);
  // dart format on

  const CardBlockChoice(this.reason, this.note);

  final String reason;
  final String? note;

  Map<String, Object?> toJson() => {'reason': reason, 'note': ?note};
}

@immutable
final class StudentCardInfo {
  const StudentCardInfo({
    required this.id,
    required this.number,
    required this.status,
    this.blockedAt,
    this.blockedReason,
  });

  factory StudentCardInfo.fromJson(Map<String, Object?> json) => StudentCardInfo(
    id: json.requireString('id'),
    number: json.requireString('number'),
    status: enumFromWire(CardStatus.values, json['status']) ?? CardStatus.blocked,
    blockedAt: json.optionalDateTime('blockedAt'),
    blockedReason: json.optionalString('blockedReason'),
  );

  final String id;

  /// Kartaga bosilgan 10 xonali raqam.
  final String number;
  final CardStatus status;
  final DateTime? blockedAt;

  /// Bloklagan xodim izohi; izohsiz bo'lsa — server sabab kodini yozadi (`LOST`, `BLOCKED`).
  final String? blockedReason;

  bool get isActive => status == CardStatus.active;
}

@immutable
final class StudentGuardian {
  const StudentGuardian({
    required this.id,
    required this.fullName,
    required this.relation,
    required this.phone,
    this.inApp = false,
  });

  factory StudentGuardian.fromJson(Map<String, Object?> json) => StudentGuardian(
    id: json.requireString('id'),
    fullName: json['fullName'] is String ? json['fullName']! as String : '',
    relation: GuardianRelation.parse(json.optionalString('relation')),
    phone: json['phone'] is String ? json['phone']! as String : '',
    inApp: json['inApp'] == true,
  );

  final String id;
  final String fullName;
  final GuardianRelation relation;
  final String phone;

  /// Parvoz Parents ilovasida bog'langan — maktab xabarlari (karta bloki ham) shu yerga boradi.
  final bool inApp;
}

/// Bugungi kirish usuli: karta, darvozada navbatchi (kod bilan), bola ilovasi QR yoki qo'lda belgi.
enum EntryMethod { card, kiosk, qr, manual }

/// Bugungi (Toshkent kuni) birinchi kirish.
@immutable
final class StudentEntry {
  const StudentEntry({required this.time, required this.method});

  /// Noma'lum usul — qo'lda deb olinadi (karta deb ko'rsatish noto'g'ri bo'lardi).
  static StudentEntry? fromJson(Object? json) {
    if (json is! Map) return null;
    final map = jsonObject(json, 'entryToday');
    final time = map.optionalString('time');
    if (time == null || time.isEmpty) return null;
    return StudentEntry(time: time, method: enumFromWire(EntryMethod.values, map['method']) ?? EntryMethod.manual);
  }

  /// Toshkent vaqti «08:41».
  final String time;
  final EntryMethod method;
}

@immutable
final class LeaderStudent {
  const LeaderStudent({
    required this.id,
    required this.fullName,
    required this.cards,
    required this.guardians,
    this.className,
    this.studentCode,
    this.entryToday,
  });

  factory LeaderStudent.fromJson(Map<String, Object?> json) => LeaderStudent(
    id: json.requireString('id'),
    fullName: json['fullName'] is String ? json['fullName']! as String : '',
    className: json.optionalString('className'),
    studentCode: json.optionalString('studentCode'),
    entryToday: StudentEntry.fromJson(json['entryToday']),
    cards: lenientList(json, 'cards', StudentCardInfo.fromJson),
    guardians: lenientList(json, 'guardians', StudentGuardian.fromJson),
  );

  final String id;
  final String fullName;
  final String? className;

  /// Maktab ichidagi kod («P-0912»); eski server bermasa — `null`.
  final String? studentCode;

  /// Bugun kirmagan — `null`.
  final StudentEntry? entryToday;
  final List<StudentCardInfo> cards;
  final List<StudentGuardian> guardians;

  /// Bloklanadigan karta (server faollarini birinchi beradi).
  StudentCardInfo? get activeCard => cards.where((card) => card.isActive).firstOrNull;

  /// Kamida bitta vasiy Parvoz Parents ilovasida — bloklashda xabar shunga boradi.
  bool get hasGuardianInApp => guardians.any((guardian) => guardian.inApp);
}

/// «Boshqaruv» plitkasi uchun: doiradagi o'quvchilar va ulardan faol kartasizlar soni.
@immutable
final class StudentsSummary {
  const StudentsSummary({required this.total, required this.withoutCard});

  factory StudentsSummary.fromJson(Map<String, Object?> json) =>
      StudentsSummary(total: json.requireInt('total'), withoutCard: json.requireInt('withoutCard'));

  final int total;
  final int withoutCard;
}

/// Qidiruv kamida shuncha belgi (server ham shuni talab qiladi — kamida bo'lsa 400).
const int minStudentSearch = 2;

/// Server qidiruvi kabi: ortiqcha bo'shliqlar bittaga, chetlari kesiladi.
String normalizeStudentSearch(String raw) => raw.replaceAll(RegExp(r'\s+'), ' ').trim();

/// Ro'yxat so'rovi: sinf (`classId`) yoki ism bo'yicha qidiruv (`search`, kamida [minStudentSearch] belgi).
typedef StudentQuery = ({String? classId, String? search});

/// Ro'yxat qatori: ism, sinf (sinfsiz o'quvchida — `null`) va faol karta bor-yo'qligi.
@immutable
final class StudentListItem {
  const StudentListItem({
    required this.id,
    required this.fullName,
    required this.hasActiveCard,
    this.classId,
    this.className,
  });

  factory StudentListItem.fromJson(Map<String, Object?> json) => StudentListItem(
    id: json.requireString('id'),
    fullName: json['fullName'] is String ? json['fullName']! as String : '',
    classId: json.optionalString('classId'),
    className: json.optionalString('className'),
    hasActiveCard: json['hasActiveCard'] == true,
  );

  final String id;
  final String fullName;
  final String? classId;
  final String? className;

  /// Faol karta yo'q (berilmagan, yo'qolgan yoki bloklangan) — kioskdan o'tolmaydi.
  final bool hasActiveCard;
}
