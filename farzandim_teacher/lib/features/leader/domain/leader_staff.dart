// «Xodimlar» (TZ U58, dizayn D12–D14) — `GET /school/leader/staff`, `GET /school/leader/staff/:id`, yangi xodim va
// bir martalik ulanish kodi. Javoblarda telefon, login va faollik yo'q.
//
// «Ustoz kafolati» (egasi qoidasi): bitta o'qituvchining faollik sonlari (yo'qlama, uy ishi, javob vaqti) ilovada hech
// qachon ko'rsatilmaydi — server bersa ham bu modellar ularni o'qimaydi.

import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Server rollari (`SchoolStaffRole`).
abstract final class StaffRole {
  static const director = 'DIRECTOR';
  static const admin = 'ADMIN';
  static const homeroom = 'HOMEROOM';
  static const teacher = 'TEACHER';
  static const duty = 'DUTY';
  static const psychologist = 'PSYCHOLOGIST';
  static const accountant = 'ACCOUNTANT';

  /// O'quv ishlari bo'yicha direktor o'rinbosari («Zavuch»): jadval, dars yuklamasi, sinflar.
  static const academicDeputy = 'ACADEMIC_DEPUTY';

  /// Rahbariyat (direktor, administrator, zavuch). Direktorga xos amallar — alohida ruxsat bilan.
  static bool isLeader(String role) => role == director || role == admin || role == academicDeputy;

  /// Telefondan to'xtatiladigan / qayta faollashtiriladigan rollar (server `LEADER_SUSPENDABLE_ROLES`).
  static const Set<String> suspendable = {teacher, homeroom, duty, accountant};

  /// Telefondan qo'shiladigan rollar (server `LEADER_CREATABLE_ROLES`); qolganlari — panelda, psixolog — operatorda.
  static const List<String> creatable = [teacher, homeroom];
}

/// Ro'yxat qatori (D12).
@immutable
final class StaffListItem {
  const StaffListItem({
    required this.id,
    required this.fullName,
    required this.position,
    required this.role,
    required this.active,
    required this.appConnected,
    required this.classNames,
  });

  factory StaffListItem.fromJson(Map<String, Object?> json) => StaffListItem(
    id: json.requireString('id'),
    fullName: json.requireString('fullName'),
    position: json['position'] is String ? json['position']! as String : '',
    role: json.requireString('role'),
    active: json.requireBool('active'),
    appConnected: json.requireBool('appConnected'),
    classNames: json['classNames'] is List ? json.stringList('classNames') : const [],
  );

  final String id;
  final String fullName;
  final String position;
  final String role;
  final bool active;

  /// Ilovada faol sessiyasi bor.
  final bool appConnected;
  final List<String> classNames;
}

@immutable
final class StaffDirectory {
  const StaffDirectory({required this.items, required this.total, required this.connected, int? inAppToday})
    : inAppToday = inAppToday ?? connected;

  factory StaffDirectory.fromJson(Map<String, Object?> json) {
    final summary = json.requireObject('summary');
    return StaffDirectory(
      items: lenientList(json, 'items', StaffListItem.fromJson),
      total: summary.requireInt('total'),
      connected: summary.requireInt('connected'),
      inAppToday: summary.optionalInt('inAppToday'),
    );
  }

  final List<StaffListItem> items;
  final int total;
  final int connected;

  /// Bugun ilovani ochganlar — faqat umumiy son (kim qachon kirgani ko'rsatilmaydi). Eski server — [connected].
  final int inAppToday;
}

/// To'xtatilgan xodim: sabab faqat direktorga keladi (admin — `null`).
typedef StaffSuspension = ({String? reason, DateTime at});

/// Dars yuklamasi: sinf va fan (`SchoolSubjectKey`; fansiz — `null`).
typedef TeachingLine = ({String classId, String className, String? subject});

/// Xodim varag'i (D13): vakolatlar va to'xtatish sababi.
@immutable
final class StaffCard {
  const StaffCard({
    required this.id,
    required this.fullName,
    required this.position,
    required this.role,
    required this.active,
    required this.appConnected,
    required this.homeroomClasses,
    required this.teaching,
    this.suspension,
  });

  factory StaffCard.fromJson(Map<String, Object?> json) {
    final suspension = json['suspension'];
    return StaffCard(
      id: json.requireString('id'),
      fullName: json.requireString('fullName'),
      position: json['position'] is String ? json['position']! as String : '',
      role: json.requireString('role'),
      active: json.requireBool('active'),
      appConnected: json.requireBool('appConnected'),
      suspension: suspension is Map ? _suspension(jsonObject(suspension, 'suspension')) : null,
      homeroomClasses: lenientList(
        json,
        'homeroomClasses',
        (item) => (id: item.requireString('id'), name: item.requireString('name')),
      ),
      teaching: lenientList<TeachingLine>(
        json,
        'teaching',
        (item) => (
          classId: item.requireString('classId'),
          className: item['className'] is String ? item['className']! as String : '',
          subject: item.optionalString('subject'),
        ),
      ),
    );
  }

  static StaffSuspension _suspension(Map<String, Object?> json) =>
      (reason: json.optionalString('reason'), at: json.requireDateTime('at'));

  final String id;
  final String fullName;
  final String position;
  final String role;
  final bool active;
  final bool appConnected;
  final StaffSuspension? suspension;
  final List<({String id, String name})> homeroomClasses;
  final List<TeachingLine> teaching;

  /// Sinf yoki dars yuklamasi bor — o'qituvchi ilovaga shusiz ulanmaydi (server `MOBILE_NO_ASSIGNMENT`).
  bool get hasAssignment => homeroomClasses.isNotEmpty || teaching.isNotEmpty;

  /// Ilovaga ulash kodi berilishi mumkin (server `activation.service`: faol, psixolog emas, rahbar yoki vakolati bor).
  /// Aks holda server xodimning sababini (`STAFF_INACTIVE`, `MOBILE_NO_ASSIGNMENT`…) qaytaradi — ilova so'ramaydi.
  bool get canLinkApp => active && role != StaffRole.psychologist && (StaffRole.isLeader(role) || hasAssignment);
}

/// Bir martalik ulanish kodi (TZ U01): QR va 10 belgi. Faqat shu javobda ko'rinadi — saqlanmaydi.
@immutable
final class InviteCode {
  const InviteCode({required this.code, required this.qrPayload, required this.expiresAt, required this.firstLink});

  factory InviteCode.fromJson(Map<String, Object?> json) => InviteCode(
    code: json.requireString('code'),
    qrPayload: json.requireString('qrPayload'),
    expiresAt: json.requireDateTime('expiresAt'),
    firstLink: json['kind'] != 'RESET',
  );

  /// «ABCD-EFG-HIJ».
  final String code;
  final String qrPayload;
  final DateTime expiresAt;

  /// Birinchi ulanish (72 soat); `false` — yangi telefon / tiklash kodi (24 soat, eski telefon chiqarildi).
  final bool firstLink;
}

/// Yangi xodim formasi (D14).
@immutable
final class StaffDraft {
  const StaffDraft({
    required this.fullName,
    required this.phone,
    required this.role,
    required this.position,
    required this.classIds,
    this.subject,
  });

  final String fullName;

  /// `+998901234567`.
  final String phone;
  final String role;
  final String position;
  final List<String> classIds;

  /// Faqat o'qituvchiga.
  final String? subject;

  Map<String, Object?> toJson() => {
    'fullName': fullName,
    'position': position,
    'phone': phone,
    'role': role,
    'classIds': classIds,
    if (subject != null) 'subject': subject,
  };

  @override
  bool operator ==(Object other) =>
      other is StaffDraft &&
      other.fullName == fullName &&
      other.phone == phone &&
      other.role == role &&
      other.position == position &&
      listEquals(other.classIds, classIds) &&
      other.subject == subject;

  @override
  int get hashCode => Object.hash(fullName, phone, role, position, Object.hashAll(classIds), subject);
}

/// Yaratildi: varaq va kod. Kod berilmagan bo'lishi mumkin (`null`) — keyin varaqdan qayta so'raladi.
typedef CreatedStaff = ({StaffCard staff, InviteCode? code});

/// Telefon raqami server shaklida (`+998` va 9 raqam): «90 123 45 67», «+998 90 123-45-67» → «+998901234567»; boshqa
/// uzunlik — `null` (forma xato ko'rsatadi).
String? uzPhone(String input) {
  final digits = input.replaceAll(RegExp(r'\D'), '');
  if (digits.length == 9) return '+998$digits';
  if (digits.length == 12 && digits.startsWith('998')) return '+$digits';
  return null;
}
