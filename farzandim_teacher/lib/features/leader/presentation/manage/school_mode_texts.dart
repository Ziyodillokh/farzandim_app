// «Boshqaruv» → School Mode holati (D10) va favqulodda rejim (D11) matnlari (o'zbek, lotin). Bo'linmaydigan bo'laklar:
// son va birlik (`countOf`), «·» oldi (`dot`), sinf nomidagi chiziqcha (`classLabel`).

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart' show idempotencyInProgress;
import 'package:farzandim_teacher/features/leader/domain/school_mode.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:parvoz_core/parvoz_core.dart';

// ─── School Mode (D10) ─────────────────────────────────────────────────

/// Holat belgisi: rang va yozuv.
typedef ModeBadge = ({String label, GChipKind kind});

/// Kartadagi holat: sarlavha, izoh va belgi.
typedef ModeHeadline = ({String title, String subtitle, ModeBadge badge});

ModeHeadline schoolModeHeadline(SchoolModeOverview overview) {
  final emergency = overview.emergency;
  final phones = countOf(overview.appliedPhones, 'telefon');
  if (emergency.active) {
    return (
      title: 'Favqulodda: telefonlar ochiq',
      subtitle: emergencyScopeText(emergency),
      badge: (label: "To'xtatilgan", kind: GChipKind.sos),
    );
  }
  if (!overview.policyEnabled) {
    return (
      title: "O'chirilgan",
      subtitle: 'Maktab panelida yoqiladi',
      badge: (label: "O'chiq", kind: GChipKind.neutral),
    );
  }
  if (overview.holidayName case final holiday?) {
    return (
      title: 'Bugun bayram',
      subtitle: holiday.isEmpty ? "Cheklov yo'q" : holiday,
      badge: (label: 'Dam', kind: GChipKind.neutral),
    );
  }
  const working = (label: 'Ishlayapti', kind: GChipKind.ok);
  const waiting = (label: 'Kutmoqda', kind: GChipKind.neutral);
  final shift = overview.currentShift;
  final prefix = shift != null && overview.shifts.length > 1 && shift.name.isNotEmpty ? '${shift.name}$dot' : '';
  final until = shift?.endsAt == null ? phones : '${shift!.endsAt}${nbsp}gacha$dot$phones';
  final badge = overview.restrictedClasses > 0 ? working : waiting;
  return switch (shift?.phase) {
    BellPhaseKind.lesson => (
      title: '${prefix}Yoqilgan$dot${shift?.periodNo ?? 1}-dars',
      subtitle: until,
      badge: badge,
    ),
    BellPhaseKind.recess => (title: '${prefix}Tanaffus', subtitle: until, badge: badge),
    BellPhaseKind.before => (
      title: '${prefix}Darslar ${shift?.startsAt ?? ''}${nbsp}da boshlanadi',
      subtitle: 'Cheklov dars bilan yoqiladi',
      badge: waiting,
    ),
    BellPhaseKind.after => (title: 'Bugungi darslar tugadi', subtitle: "Cheklov yo'q", badge: waiting),
    BellPhaseKind.dayOff || null => (title: "Bugun dars yo'q", subtitle: "Cheklov yo'q", badge: waiting),
  };
}

/// «Butun maktab» yoki «2 ta sinf: 5-A, 6-B».
String emergencyScopeText(EmergencyState emergency) {
  if (emergency.wholeSchool) return 'Butun maktab';
  final names = emergency.classNames.map(classLabel).join(', ');
  return names.isEmpty ? 'Tanlangan sinflar' : names;
}

/// Qizil tasma izohi: «Butun maktab · Evakuatsiya · 10:13 dan».
String emergencyBandText(EmergencyState emergency) => [
  emergencyScopeText(emergency),
  if (emergency.reason.isNotEmpty) emergency.reason,
  if (emergency.at case final at?) '${tashkentClock(at)}${nbsp}dan',
].join(dot);

/// O'zi qachon tugaydi (server muddati — kun oxiri, Toshkent).
String emergencyUntilText(EmergencyState emergency) {
  final until = emergency.until;
  if (until == null) return "Bugun kun oxirigacha — ertaga School Mode o'zi qaytadi";
  return "${leaderDayMonth(until)}, ${tashkentClock(until)}${nbsp}gacha — keyin School Mode o'zi qaytadi";
}

// ─── Favqulodda sababi (D11) ───────────────────────────────────────────

enum EmergencyReason { evacuation, earthquake, other }

String emergencyReasonTitle(EmergencyReason reason) => switch (reason) {
  EmergencyReason.evacuation => 'Evakuatsiya',
  EmergencyReason.earthquake => 'Zilzila',
  EmergencyReason.other => 'Boshqa',
};

String emergencyReasonHint(EmergencyReason reason) => switch (reason) {
  EmergencyReason.evacuation => "yong'in, gaz",
  EmergencyReason.earthquake => 'silkinish',
  EmergencyReason.other => 'izoh bilan',
};

const int emergencyNoteMax = 300;

/// Favqulodda amallardagi xato: tushunarli sabab; qolganlari — umumiy matn.
String emergencyFailureText(ApiFailure failure, {required bool turningOn}) => switch (failure) {
  NetworkFailure() when turningOn =>
    "Javob kelmadi — rejim yoqilgan bo'lishi mumkin. Qayta bosib turing: ikki marta yoqilmaydi.",
  RequestFailure(code: idempotencyInProgress) => "So'rov hali bajarilmoqda — birozdan so'ng holatni yangilang.",
  RequestFailure(statusCode: 409) when turningOn => 'Favqulodda rejim allaqachon yoqilgan.',
  RequestFailure(statusCode: 409) => "Favqulodda rejim allaqachon o'chirilgan.",
  RequestFailure(statusCode: 403, code: ApiErrorCode.forbidden) => "Bu amal uchun huquqingiz yo'q.",
  ValidationFailure() => 'Sababni va xabarni yozing (300 belgigacha).',
  _ => failureText(failure),
};

// ─── Ota-onalarga xabar (D11) ──────────────────────────────────────────

/// Tayyor matn (o'zgartirsa bo'ladi).
const String emergencyParentDefault = 'Bolalar xavfsiz joyda';

/// Server `EMERGENCY_PARENT_MESSAGE_MAX`.
const int emergencyParentMax = 300;

/// Yoqilgandan keyin: xabar ketdimi.
String emergencyParentResultText(EmergencyParentMessage result) => result.sent
    ? (result.recipients > 0
          ? "Ota-onalarga xabar yuborildi$dot${countOf(result.recipients, 'vasiy')}"
          : 'Xabar yuboriladigan vasiy topilmadi')
    : "Ota-onalarga xabar yuborilmadi — pastdagi «Ota-onalarga e'lon» bilan yuboring.";

// ─── Istisnolar («Istisnolar · N») ─────────────────────────────────────

/// «14:30 gacha» (bugun) yoki «12-dekabr, 14:30 gacha».
String exceptionUntilText(DateTime until, {DateTime? now}) {
  final today = leaderDayMonth(now ?? DateTime.now());
  final day = leaderDayMonth(until);
  final time = '${tashkentClock(until)}${nbsp}gacha';
  return day == today ? time : '$day, $time';
}

String exceptionByText(String byName) => 'Bergan: $byName';

String exceptionRevokedText(String studentName) =>
    "Istisno bekor qilindi — ${studentName.isEmpty ? "o'quvchi" : studentName} telefoni yana cheklanadi.";

String exceptionRevokeFailureText(ApiFailure failure) => switch (failure) {
  NetworkFailure() => "Javob kelmadi — istisno bekor qilingan bo'lishi mumkin. Qayta urinsangiz, takrorlanmaydi.",
  RequestFailure(code: idempotencyInProgress) => "So'rov hali bajarilmoqda — birozdan so'ng ro'yxatni yangilang.",
  RequestFailure(statusCode: 409) => 'Istisno allaqachon tugagan yoki bekor qilingan.',
  RequestFailure(statusCode: 404) => "Istisno topilmadi — ro'yxat yangilandi.",
  RequestFailure(statusCode: 403, code: ApiErrorCode.forbidden) => "Istisnoni bekor qilishga huquqingiz yo'q.",
  _ => failureText(failure),
};
