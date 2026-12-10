// Bosilgan push → ilova ichidagi manzil (yagona jadval). Push ma'lumoti tashqi kirish: faqat ma'lum tur va to'g'ri
// shakldagi id manzilga aylanadi; noma'lum tur, yetishmagan yoki buzuq maydon — `null` (ilova odatdagidek ochiladi,
// hech narsa yiqilmaydi). Push tarkibi — docs/USTOZ-AUTH-API.md («Push tarkibi», P29c).
//
// Server xodim telefoniga yuboradiganlar (backend `staff-notify/staff-push.i18n.ts`):
// - `type: STAFF_PUSH` — `kind` (`STAFF_PUSH_KINDS`), `count`, `classId?` (dispetcher qo'shadi) va toifaning id'si;
// - `type: STAFF_DIGEST` — ertalabki yig'ma, id'siz;
// - `type: STAFF_SESSION_WIPE` — faqat ma'lumotli tozalash xabari: uni `parvoz_core` `PushRouter` o'zi bajaradi, ilovaga
//   ochish uchun hech qachon kelmaydi (kelsa ham — `null`, hech qayoqqa o'tilmaydi).
// Yangi toifa — [_staffPushKinds] da bitta qator.

import 'package:farzandim_teacher/app/routes.dart';

/// `data` → manzil (`null` — ochiladigan ekran yo'q).
typedef PushRouteOf = String? Function(Map<String, Object?> data);

/// Xodim pushi turlari va toifalari (server `data.type`, `data.kind`).
abstract final class StaffPushData {
  static const staffPush = 'STAFF_PUSH';

  /// Ertalabki yig'ma (sokin vaqtda ushlangan pushlar soni, `data: { type }` xolos).
  static const staffDigest = 'STAFF_DIGEST';

  /// 1-dars yo'qlamasi (P29c): `classId`, `step: START | REMINDER`, `count`.
  static const rollCall = 'ROLLCALL';

  /// Erta ketish so'rovi (U32): `earlyExitId`, `classId`, `count` (backend `attendance-early-exit-push.service.ts`).
  static const earlyExit = 'EARLY_EXIT';

  /// «Sababli» ariza (U35): `absenceNoticeId`, `classId`, `count` (backend `absence-notice-push.service.ts`).
  static const absenceNotice = 'ABSENCE_NOTICE';

  /// Davomat ziddiyati, «Darsda yo'q» ham (U31, U39): `conflictId`, `classId` (backend `attendance-conflict.service.ts`).
  static const attendanceConflict = 'ATTENDANCE_CONFLICT';

  /// Dars vaqtida maktabdan chiqdi (U31) — o'sha ziddiyat: `conflictId`, `classId`.
  static const steppedOut = 'STEPPED_OUT';

  /// Ota-onadan yangi xabar (U42): `threadId`, `classId` (backend `parent-threads.service.ts`).
  static const parentMessage = 'PARENT_MESSAGE';

  /// Tekshirish uchun uy ishlari (U24): kunlik bitta yig'ma, id yo'q — faqat `classId` (`homework-submit.service.ts`).
  static const homeworkSubmitted = 'HOMEWORK_SUBMITTED';

  /// Rahbar e'loni xodimlarga (U56): `announcementId` (`leader-announcements.service.ts`) — matni lentada.
  static const announcement = 'ANNOUNCEMENT';

  /// Rahbariyatga bildirilgan suhbat (U16, U55) — faqat direktorga: `threadId` (`staff-threads.service.ts`).
  static const threadEscalated = 'THREAD_ESCALATED';
}

/// Server id'lari — uuid; boshqa shakldagi qiymat manzilga qo'yilmaydi.
final RegExp _idShape = RegExp(r'^[A-Za-z0-9_-]{1,64}$');

/// [value] to'g'ri id bo'lsa — [route] (id bilan), aks holda `null`.
String? _withId(Object? value, String Function(String id) route) =>
    value is String && _idShape.hasMatch(value) ? route(value) : null;

/// Ziddiyat (ikkala toifa): id bo'lsa — ro'yxat va shu ziddiyat varag'i, aks holda ro'yxatning o'zi.
String _conflict(Map<String, Object?> data) => _withId(data['conflictId'], AppRoutes.conflict) ?? AppRoutes.conflicts;

/// `data.type == STAFF_PUSH` — `data.kind` bo'yicha. Id bo'lmasa yoki buzuq bo'lsa — o'sha bo'lim ro'yxati (yozuv baribir
/// o'sha yerda). Xodim e'loni — bildirishnomalar lentasi (matn o'sha yerda). Rahbariyatga bildirilgan suhbat (faqat
/// direktorga) — rahbar «Xabarlar»idagi suhbat (rahbar qobig'ida ochiladi).
final Map<String, PushRouteOf> _staffPushKinds = {
  StaffPushData.rollCall: (data) => _withId(data['classId'], AppRoutes.rollCall),
  StaffPushData.earlyExit: (data) => _withId(data['earlyExitId'], AppRoutes.earlyExit) ?? AppRoutes.earlyExits,
  StaffPushData.absenceNotice: (data) =>
      _withId(data['absenceNoticeId'], AppRoutes.absenceNotice) ?? AppRoutes.absenceNotices,
  StaffPushData.attendanceConflict: _conflict,
  StaffPushData.steppedOut: _conflict,
  StaffPushData.parentMessage: (data) => _withId(data['threadId'], AppRoutes.thread) ?? AppRoutes.messages,
  // Server id bermaydi: «Uy ishi» tabida «Tekshirishga» bo'limi tepada.
  StaffPushData.homeworkSubmitted: (_) => AppRoutes.homework,
  StaffPushData.announcement: (_) => AppRoutes.notifications,
  StaffPushData.threadEscalated: (data) =>
      _withId(data['threadId'], AppRoutes.leaderEscalation) ?? AppRoutes.leaderMessages,
};

/// `data.type` bo'yicha.
final Map<String, PushRouteOf> _byType = {
  StaffPushData.staffPush: (data) {
    final kind = data['kind'];
    return kind is String ? _staffPushKinds[kind]?.call(data) : null;
  },
  StaffPushData.staffDigest: (_) => AppRoutes.notifications,
};

/// Bosilgan pushning manzili; ilova bilmaydigan tur yoki buzuq ma'lumot — `null`.
String? pushRoute(Map<String, Object?> data) {
  final type = data['type'];
  return type is String ? _byType[type]?.call(data) : null;
}
