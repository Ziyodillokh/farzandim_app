// «Sababli» arizalar (E24, TZ U35) matnlari: sabab, holat, kunlar, yuborgan vasiy va qaror qatori. O'zbek (lotin).

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/domain/absence_notice.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/early_exit_texts.dart';

extension AbsenceNoticeReasonLook on AbsenceNoticeReason {
  String get label => switch (this) {
    AbsenceNoticeReason.illness => 'Kasallik',
    AbsenceNoticeReason.family => 'Oilaviy sabab',
    AbsenceNoticeReason.other => 'Boshqa sabab',
  };

  GIconData get icon => switch (this) {
    AbsenceNoticeReason.illness => GIcons.stethoscope,
    AbsenceNoticeReason.family => GIcons.house,
    AbsenceNoticeReason.other => GIcons.question,
  };

  GHue get hue => switch (this) {
    AbsenceNoticeReason.illness => GHue.rose,
    AbsenceNoticeReason.family => GHue.gold,
    AbsenceNoticeReason.other => GHue.slate,
  };
}

extension AbsenceNoticeStatusLook on AbsenceNoticeStatus {
  String get label => switch (this) {
    AbsenceNoticeStatus.pending => waitingLabel,
    AbsenceNoticeStatus.confirmed => 'Tasdiqlangan',
    AbsenceNoticeStatus.rejected => 'Rad etilgan',
  };

  GIconData get icon => switch (this) {
    AbsenceNoticeStatus.pending => waitingIcon,
    AbsenceNoticeStatus.confirmed => GIcons.checkCircle,
    AbsenceNoticeStatus.rejected => GIcons.xCircle,
  };

  GChipKind get chipKind => switch (this) {
    AbsenceNoticeStatus.pending => GChipKind.neutral,
    AbsenceNoticeStatus.confirmed => GChipKind.ok,
    AbsenceNoticeStatus.rejected => GChipKind.sos,
  };
}

GChip noticeStatusChip(AbsenceNotice notice) =>
    GChip(label: notice.status.label, icon: notice.status.icon, kind: notice.status.chipKind);

DateTime _day(String dayKey) => DateTime.parse('${dayKey}T00:00:00Z');

/// `2026-12-09` → «09.12».
String shortDay(String dayKey) {
  final parts = dayKey.split('-');
  return parts.length == 3 ? '${parts[2]}.${parts[1]}' : dayKey;
}

/// Bir kun: «Bugun», «Ertaga», «Kecha» yoki «09.12»; oraliq: «09.12–11.12».
String noticeDaysTitle(AbsenceNotice notice, String today) {
  if (!notice.isSingleDay) return '${shortDay(notice.fromDate)}–${shortDay(notice.toDate)}';
  final shift = _day(notice.fromDate).difference(_day(today)).inDays;
  return switch (shift) {
    0 => 'Bugun',
    1 => 'Ertaga',
    -1 => 'Kecha',
    _ => shortDay(notice.fromDate),
  };
}

/// Kalendar kunlari soni (chegaralar ichida): «1 kun», «3 kun».
String noticeDaysCount(AbsenceNotice notice) {
  final days = _day(notice.toDate).difference(_day(notice.fromDate)).inDays + 1;
  return '${days < 1 ? 1 : days} kun';
}

/// Ro'yxat qatori: «6-B · Kasallik · Bugun».
String noticeSubtitle(AbsenceNotice notice, String today) => [
  if (notice.className.isNotEmpty) notice.className,
  notice.reason.label,
  noticeDaysTitle(notice, today),
].join(' · ');

/// «6-B · Karimova Dilnoza yubordi».
String noticeSenderLine(AbsenceNotice notice) => [
  if (notice.className.isNotEmpty) notice.className,
  '${notice.guardianName ?? 'Ota-ona'} yubordi',
].join(' · ');

/// Yuborilgan vaqt: bugun — «07:40», boshqa kun — «08.12 07:40».
String noticeSubmittedText(AbsenceNotice notice, String today) {
  final clock = tashkentClock(notice.submittedAt);
  final day = tashkentDayKey(notice.submittedAt);
  return day == today ? clock : '${shortDay(day)} $clock';
}

/// Qaror qatori: «Tasdiqlangan · 07:52 · Tosheva Malika»; rad etilganda — sababi bilan.
String noticeDecisionText(AbsenceNotice notice) {
  final decidedAt = notice.decidedAt;
  final head = [
    notice.status.label,
    if (decidedAt != null) tashkentClock(decidedAt),
    ?notice.decidedByName,
  ].join(' · ');
  final reason = notice.rejectReason;
  return reason == null || reason.isEmpty ? head : '$head\nSabab: $reason';
}

/// «Ma'lumotnoma ko'rildi» qatori izohi.
String certificateSubtitle(AbsenceNotice notice) {
  final seenAt = notice.certificateSeenAt;
  if (seenAt != null) {
    return ['Belgilandi ${tashkentClock(seenAt)}', ?notice.certificateSeenByName].join(' · ');
  }
  if (notice.status == AbsenceNoticeStatus.rejected) return 'Rad etilgan arizaga belgilanmaydi';
  return "Qog'oz ma'lumotnomani ko'rganingizda belgilang";
}

const String noticeStaleText = "Ariza boshqa joyda ko'rib chiqilgan — hozirgi holati ko'rsatildi.";
const String noticeRejectedCertificateText = "Ariza rad etilgan — ma'lumotnoma belgilanmaydi.";
const String noticeMissingText = "Ariza topilmadi — u boshqa sinfniki yoki 14 kundan eski bo'lishi mumkin.";
const String noticeConfirmedText = 'Tasdiqlandi — bu kunlar «Sababli» deb belgilandi.';
const String noticeRejectedText = "Rad etildi — sabab ota-onaga ko'rinadi.";
