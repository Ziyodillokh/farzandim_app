// Rahbar telefonidagi ruxsatlar (`/auth/me` → `permissions`; server `MOBILE_LEADER_PERMISSIONS`, `school/auth/leader.ts`).
// «Boshqaruv» tugmalari shu ro'yxatdan chiqariladi: direktor — xodim qo'shish / to'xtatish bilan, admin — davomat
// belgilash bilan. Server baribir tekshiradi; ilova ruxsati yo'q tugmani ko'rsatmaydi.

import 'package:parvoz_core/parvoz_core.dart';

abstract final class LeaderPermission {
  static const schoolModeView = 'schoolMode.view';

  /// Istisnoni bekor qilish (yaratish — panelda).
  static const schoolModeException = 'schoolMode.exception';
  static const emergency = 'schoolMode.emergency';

  /// Eslatmalar — telefonda faqat ro'yxat.
  static const remindersManage = 'reminders.manage';
  static const staffView = 'staff.view';
  static const staffManage = 'staff.manage';
  static const staffAppAccess = 'staff.appAccess';
  static const studentsView = 'students.view';
  static const studentsManage = 'students.manage';
  static const attendanceMark = 'attendance.mark';
  static const sendSchool = 'messages.sendSchool';
  static const sendClass = 'messages.sendClass';
  static const paymentsView = 'payments.view';
  static const reportsView = 'reports.view';
  static const auditView = 'audit.view';

  /// Sinf dars jadvali va o'rinbosarlar (telefonda tahrirlash).
  static const timetableManage = 'timetable.manage';

  /// Dars yuklamasi: jadval saqlanganda yuklamalar avtomatik tuziladi; istalgan o'qituvchini tanlash mumkin.
  static const teachingManage = 'teaching.manage';
  static const classesView = 'classes.view';

  /// Karta bloki: server ikkalasidan birini so'raydi (`cards.controller.ts`).
  static bool canBlockCards(StaffMe? me) => me != null && (me.can(studentsManage) || me.can(attendanceMark));

  /// E'lon: butun maktabga yoki sinflarga.
  static bool canAnnounce(StaffMe? me) => me != null && (me.can(sendSchool) || me.can(sendClass));
}

/// `/me` hali kelmagan bo'lsa — ruxsat yo'q (tugma ko'rinmaydi).
bool leaderCan(StaffMe? me, String permission) => me?.can(permission) ?? false;
