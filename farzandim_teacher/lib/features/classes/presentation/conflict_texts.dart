// Davomat ziddiyatlari (E23·c, TZ U31, U39) matnlari: tur nomlari, varaq qatorlari, hal qilish tugmalari va ularning
// server qiymati (backend `conflictResolveSchema`: `{}` — yozuv shundayligicha tasdiqlanadi, `{ status }` — odatdagi
// tuzatish; sabab berilmasa, server uni ziddiyatdan tuzadi), «Darsda yo'q» da ota-onaga xabargacha vaqt (Q03) va xabarlar.

import 'dart:math' as math;

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_conflict.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_texts.dart';

/// «Darsda yo'q» ochilgandan keyin ota-onaga xabargacha (backend `NOT_IN_CLASS_PARENT_DELAY_MINUTES`, Q03).
const int notInClassParentDelayMinutes = 15;

/// Hal qilish tugmasi. Har biri serverga bitta qiymat: «tasdiqlash» (`{}`) yoki holat (`{ status }`).
enum ConflictChoice {
  /// «Darsda yo'q», lekin maktabda topildi — yozuv (Keldi / Kechikdi) shundayligicha.
  foundInSchool,

  /// Dars vaqtida ruxsat bilan chiqdi — yozuv shundayligicha.
  wentOutAllowed,

  /// «Sababli» o'quvchi kelgan bo'lsa ham «Sababli» qoladi.
  keepExcused,

  /// Xodim «Kelmadi» qo'ygan edi, eshik «keldi» dedi — eshik to'g'ri (yozuv shundayligicha).
  confirmArrived,
  present,
  late,
  absent,
  leftEarly,
  excused,
}

extension ConflictChoiceLook on ConflictChoice {
  String get label => switch (this) {
    ConflictChoice.foundInSchool => 'Topildi — maktabda',
    ConflictChoice.wentOutAllowed => 'Ruxsat bilan chiqdi',
    ConflictChoice.keepExcused => 'Sababli qolsin',
    ConflictChoice.confirmArrived => "Keldi — to'g'ri",
    ConflictChoice.present => AttendanceStatus.present.label,
    ConflictChoice.late => AttendanceStatus.late.label,
    ConflictChoice.absent => AttendanceStatus.absent.label,
    ConflictChoice.leftEarly => AttendanceStatus.leftEarly.label,
    ConflictChoice.excused => AttendanceStatus.excused.label,
  };

  /// Katta shriftdagi yozuv: uzun izohlar to'liq kenglikdagi tugmaga ham sig'maydi (2× da «Topildi — mak…» bo'lardi).
  String labelFor({required bool large}) {
    if (!large) return label;
    return switch (this) {
      ConflictChoice.foundInSchool => 'Topildi',
      ConflictChoice.wentOutAllowed => 'Ruxsat bilan',
      ConflictChoice.confirmArrived => 'Keldi',
      _ => label,
    };
  }

  /// Yangi holat; `null` — yozuv o'zgarmaydi (faqat tasdiqlash).
  AttendanceStatus? get status => switch (this) {
    ConflictChoice.foundInSchool ||
    ConflictChoice.wentOutAllowed ||
    ConflictChoice.keepExcused ||
    ConflictChoice.confirmArrived => null,
    ConflictChoice.present => AttendanceStatus.present,
    ConflictChoice.late => AttendanceStatus.late,
    ConflictChoice.absent => AttendanceStatus.absent,
    ConflictChoice.leftEarly => AttendanceStatus.leftEarly,
    ConflictChoice.excused => AttendanceStatus.excused,
  };

  ConflictResolution get resolution {
    final next = status;
    return next == null ? const ConflictResolution.keep() : ConflictResolution.change(next);
  }
}

extension ConflictKindLook on ConflictKind {
  /// Ro'yxat izohi: «Darsda yo'q».
  String get label => switch (this) {
    ConflictKind.notInClass => "Darsda yo'q",
    ConflictKind.steppedOut => 'Maktabdan chiqib ketdi',
    ConflictKind.excusedArrival => '«Sababli», lekin keldi',
    ConflictKind.absentArrival => '«Kelmadi», lekin keldi',
  };

  GIconData get icon => switch (this) {
    ConflictKind.notInClass => GIcons.listChecks,
    ConflictKind.steppedOut => GIcons.signOut,
    ConflictKind.excusedArrival => GIcons.sealCheck,
    ConflictKind.absentArrival => GIcons.signIn,
  };

  /// Tugmalar: birinchisi — asosiy (kanvasda «Topildi — maktabda»), qolganlari — ikkinchi darajali.
  List<ConflictChoice> get choices => switch (this) {
    ConflictKind.notInClass => const [ConflictChoice.foundInSchool, ConflictChoice.leftEarly, ConflictChoice.excused],
    ConflictKind.steppedOut => const [ConflictChoice.leftEarly, ConflictChoice.excused, ConflictChoice.wentOutAllowed],
    ConflictKind.excusedArrival => const [ConflictChoice.present, ConflictChoice.late, ConflictChoice.keepExcused],
    ConflictKind.absentArrival => const [ConflictChoice.confirmArrived, ConflictChoice.absent],
  };
}

/// Varaq qatori: ikon, izoh va qiymat.
typedef ConflictFact = ({GIconData icon, String label, String value});

/// Varaqdagi dalillar: eshik nima dedi va xodim / yo'qlama nima dedi.
List<ConflictFact> conflictFacts(AttendanceConflict item) {
  final inAt = item.record?.inAt;
  final door = (icon: GIcons.signIn, label: 'Eshik', value: inAt == null ? 'Kirgan' : '$inAt da kirgan');
  return switch (item.kind) {
    ConflictKind.notInClass => [door, (icon: GIcons.listChecks, label: '1-dars · ${item.time}', value: "Darsda yo'q")],
    ConflictKind.steppedOut => [
      if (inAt != null) door,
      (icon: GIcons.signOut, label: 'Dars vaqtida', value: '${item.time} da chiqib ketdi'),
    ],
    ConflictKind.excusedArrival => [
      (icon: AttendanceStatus.excused.icon, label: 'Belgilangan', value: AttendanceStatus.excused.label),
      (icon: GIcons.signIn, label: 'Eshik', value: '${item.time} da keldi'),
    ],
    ConflictKind.absentArrival => [
      (icon: AttendanceStatus.absent.icon, label: 'Belgilangan', value: AttendanceStatus.absent.label),
      (icon: GIcons.signIn, label: 'Eshik', value: '${item.time} da keldi'),
      if (item.record case final record?)
        (icon: record.status.icon, label: 'Hozirgi holat', value: record.status.label),
    ],
  };
}

/// «Darsda yo'q»: ota-onaga xabargacha qolgan butun daqiqalar (yuqoriga yaxlitlangan, ko'pi bilan 15); `0` — xabar
/// ketdi: server `parentNotifiedAt` bergan (telefon soati qanday bo'lmasin) yoki vaqti o'tgan (eski server). Boshqa
/// turlarda ota-onaga bunday xabar yo'q — `null`.
int? parentNoticeMinutesLeft(AttendanceConflict item, DateTime now) {
  if (item.kind != ConflictKind.notInClass) return null;
  if (item.parentNotifiedAt != null) return 0;
  final left = item.at.add(const Duration(minutes: notInClassParentDelayMinutes)).difference(now).inSeconds;
  return left <= 0 ? 0 : math.min(notInClassParentDelayMinutes, (left + 59) ~/ 60);
}

/// Ota-onaga xabar belgisi: «Ota-onaga 12 daq» (ro'yxatda ixcham — «12 daq»), vaqti o'tgach — «Ota-onaga xabar ketdi».
GChip parentNoticeChip(int minutesLeft, {bool compact = false}) {
  if (minutesLeft > 0) {
    final time = '$minutesLeft\u00A0daq';
    return GChip(label: compact ? time : 'Ota-onaga $time', icon: GIcons.timer, kind: GChipKind.sos);
  }
  return GChip(label: compact ? 'Xabar ketdi' : 'Ota-onaga xabar ketdi', icon: GIcons.paperPlaneTilt);
}

/// Ro'yxat izohi: «6-B · Darsda yo'q».
String conflictSubtitle(AttendanceConflict item) =>
    [if (item.className.isNotEmpty) item.className, item.kind.label].join(' · ');

/// Hal qilingach ro'yxatdagi xabar.
String conflictDoneText(String studentName, ConflictChoice choice) {
  final status = choice.status;
  return status == null ? 'Tasdiqlandi: $studentName' : '$studentName — «${status.label}»';
}

const String conflictParentNote = "«Darsda yo'q» 15 daqiqada hal qilinmasa, ota-onaga xabar boradi.";
const String conflictStaleText =
    "Bu ziddiyat boshqa joyda hal qilingan yoki o'quvchi qaytib kirgan — ro'yxat yangilandi.";
const String conflictMissingText = 'Ziddiyat topilmadi — u allaqachon hal qilingan yoki sizning sinfingizniki emas.';
