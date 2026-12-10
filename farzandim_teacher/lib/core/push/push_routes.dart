// Bosilgan push → ilova ichidagi manzil (yagona jadval). Push ma'lumoti tashqi kirish: faqat ma'lum tur va to'g'ri
// shakldagi id manzilga aylanadi; noma'lum tur, yetishmagan yoki buzuq maydon — `null` (ilova odatdagidek ochiladi,
// hech narsa yiqilmaydi). Push tarkibi — docs/USTOZ-AUTH-API.md («Push tarkibi», P29c).
//
// Yangi toifa — jadvalda bitta qator, masalan:
//   'PARENT_MESSAGE': (data) => _withId(data['threadId'], AppRoutes.thread) ?? AppRoutes.messages,
//   'HOMEWORK_SUBMITTED': (_) => AppRoutes.homework,
//   'THREAD_ESCALATED': (_) => AppRoutes.notifications,
// boshqa `data.type` (masalan `STAFF_DIGEST` → AppRoutes.notifications) — [_byType] da.

import 'package:farzandim_teacher/app/routes.dart';

/// `data` → manzil (`null` — ochiladigan ekran yo'q).
typedef PushRouteOf = String? Function(Map<String, Object?> data);

/// Xodim pushi turlari va toifalari (server `data.type`, `data.kind`).
abstract final class StaffPushData {
  static const staffPush = 'STAFF_PUSH';

  /// 1-dars yo'qlamasi (P29c): `classId`, `step: START | REMINDER`, `count`.
  static const rollCall = 'ROLLCALL';

  /// Erta ketish so'rovi (U32): `earlyExitId`, `classId`, `count` (backend `attendance-early-exit-push.service.ts`).
  static const earlyExit = 'EARLY_EXIT';

  /// «Sababli» ariza (U35): `absenceNoticeId`, `classId`, `count` (backend `absence-notice-push.service.ts`).
  static const absenceNotice = 'ABSENCE_NOTICE';
}

/// Server id'lari — uuid; boshqa shakldagi qiymat manzilga qo'yilmaydi.
final RegExp _idShape = RegExp(r'^[A-Za-z0-9_-]{1,64}$');

/// [value] to'g'ri id bo'lsa — [route] (id bilan), aks holda `null`.
String? _withId(Object? value, String Function(String id) route) =>
    value is String && _idShape.hasMatch(value) ? route(value) : null;

/// `data.type == STAFF_PUSH` — `data.kind` bo'yicha.
final Map<String, PushRouteOf> _staffPushKinds = {
  StaffPushData.rollCall: (data) => _withId(data['classId'], AppRoutes.rollCall),
  // Id bo'lmasa yoki buzuq bo'lsa — ro'yxat (so'rov / ariza baribir o'sha yerda).
  StaffPushData.earlyExit: (data) => _withId(data['earlyExitId'], AppRoutes.earlyExit) ?? AppRoutes.earlyExits,
  StaffPushData.absenceNotice: (data) =>
      _withId(data['absenceNoticeId'], AppRoutes.absenceNotice) ?? AppRoutes.absenceNotices,
};

/// `data.type` bo'yicha.
final Map<String, PushRouteOf> _byType = {
  StaffPushData.staffPush: (data) {
    final kind = data['kind'];
    return kind is String ? _staffPushKinds[kind]?.call(data) : null;
  },
};

/// Bosilgan pushning manzili; ilova bilmaydigan tur yoki buzuq ma'lumot — `null`.
String? pushRoute(Map<String, Object?> data) {
  final type = data['type'];
  return type is String ? _byType[type]?.call(data) : null;
}
