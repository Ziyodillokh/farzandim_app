// Erta ketish (E20, TZ U32) matnlari: rad etish sabablari (o'qituvchiga qisqa nomi va ota-onaga boradigan matn —
// backend `attendance.i18n.ts` `REJECT_REASON_TEXT`, uz), ketishgacha vaqt, holat belgisi va qaror qatori.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/domain/early_exit.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_texts.dart';

/// Ketishga shuncha daqiqa (yoki kamroq) qolgan so'rov — shoshilinch (server ham shunda `NOW` push yuboradi).
const int earlyExitUrgentMinutes = 45;

extension EarlyExitRejectReasonText on EarlyExitRejectReason {
  /// Tanlov nomi.
  String get label => switch (this) {
    EarlyExitRejectReason.pickupUnverified => 'Olib ketuvchi tasdiqlanmadi',
    EarlyExitRejectReason.callSchool => "Avval bog'lanishsin",
    EarlyExitRejectReason.importantLesson => 'Muhim dars yoki nazorat ishi',
    EarlyExitRejectReason.timeUnsuitable => "Vaqt to'g'ri kelmaydi",
  };

  /// Ota-onaga boradigan matn.
  String get parentText => switch (this) {
    EarlyExitRejectReason.pickupUnverified =>
      "Olib ketuvchini tasdiqlab bo'lmadi. Iltimos, sinf rahbari bilan bog'laning.",
    EarlyExitRejectReason.callSchool => "Iltimos, sinf rahbari bilan bog'laning.",
    EarlyExitRejectReason.importantLesson => 'Bugun muhim dars yoki nazorat ishi bor.',
    EarlyExitRejectReason.timeUnsuitable => "Ko'rsatilgan vaqt to'g'ri kelmaydi — boshqa vaqtni so'rang.",
  };
}

/// «45 daq qoldi», «1 soat 20 daq qoldi», «Vaqti keldi».
String leaveInLabel(int minutes) {
  if (minutes <= 0) return 'Vaqti keldi';
  if (minutes < 60) return '$minutes daq qoldi';
  final rest = minutes % 60;
  return rest == 0 ? '${minutes ~/ 60} soat qoldi' : '${minutes ~/ 60} soat $rest daq qoldi';
}

/// Toshkent soati: «09:10».
String tashkentClock(DateTime instant) {
  final wall = tashkentWallClock(instant);
  return '${wall.hour.toString().padLeft(2, '0')}:${wall.minute.toString().padLeft(2, '0')}';
}

extension EarlyExitStatusLook on EarlyExitStatus {
  String get label => switch (this) {
    EarlyExitStatus.pending => waitingLabel,
    EarlyExitStatus.approved => 'Tasdiqlandi',
    EarlyExitStatus.rejected => 'Rad etildi',
  };

  GIconData get icon => switch (this) {
    EarlyExitStatus.pending => waitingIcon,
    EarlyExitStatus.approved => GIcons.checkCircle,
    EarlyExitStatus.rejected => GIcons.xCircle,
  };

  GChipKind get chipKind => switch (this) {
    EarlyExitStatus.pending => GChipKind.neutral,
    EarlyExitStatus.approved => GChipKind.ok,
    EarlyExitStatus.rejected => GChipKind.sos,
  };
}

/// Kutilayotgan so'rov: ketishgacha qolgan vaqt (varaqda, «Ketish vaqti» yonida); yaqin bo'lsa — qizil.
GChip earlyExitChip(EarlyExit item, DateTime now) {
  if (!item.isPending) return _statusChip(item);
  final minutes = item.minutesUntilLeave(now);
  return GChip(label: leaveInLabel(minutes), icon: GIcons.clockCountdown, kind: _leaveKind(minutes));
}

/// Ro'yxat belgisi — ixcham (ism uchun joy qolsin): kutilayotganda ketish vaqti «12:00» (yaqin bo'lsa qizil), qolgan
/// vaqt esa izoh qatorida; hal qilinganda — holat.
GChip earlyExitListChip(EarlyExit item, DateTime now) {
  if (!item.isPending) return _statusChip(item);
  return GChip(label: item.time, icon: GIcons.clockCountdown, kind: _leaveKind(item.minutesUntilLeave(now)));
}

GChip _statusChip(EarlyExit item) =>
    GChip(label: item.status.label, icon: item.status.icon, kind: item.status.chipKind);

GChipKind _leaveKind(int minutes) => minutes <= earlyExitUrgentMinutes ? GChipKind.sos : GChipKind.warn;

/// Ro'yxat qatori izohi: kutilayotganda «6-B · 37 daq qoldi», hal qilinganda «6-B · ketish 12:00».
String earlyExitSubtitle(EarlyExit item, DateTime now) => [
  if (item.className.isNotEmpty) item.className,
  if (item.isPending) leaveInLabel(item.minutesUntilLeave(now)) else 'ketish ${item.time}',
].join(' · ');

/// Qaror qatori: «Tasdiqlandi · 09:10 · Tosheva Malika», rad etilganda — sababi bilan.
String earlyExitDecisionText(EarlyExit item) {
  final decidedAt = item.decidedAt;
  final head = [
    item.status.label,
    if (decidedAt != null) tashkentClock(decidedAt),
    ?item.decidedByName,
  ].join(' · ');
  final reason = item.rejectReason;
  return reason == null ? head : '$head\nSabab: ${reason.label}';
}

/// Qaror qilingach ro'yxatdagi xabar.
String earlyExitDoneText(EarlyExit item) => '${item.status.label}: ${item.studentName}';

const String earlyExitStaleText = "Bu so'rov boshqa joyda (panelda) hal qilingan — hozirgi holati ko'rsatildi.";
const String earlyExitOutsideText =
    "Bu so'rov bugungi emas — telefondan faqat bugungilari. Maktab panelida hal qiling.";
const String earlyExitMissingText = "So'rov topilmadi — u bugungi emas yoki sizning sinfingizniki emas.";
