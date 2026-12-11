// Xatolar va holatlar matni (o'zbek, lotin — asosiy til). Rus tili lokalizatsiya bilan qo'shiladi.

import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:parvoz_core/parvoz_core.dart';

const _askNewCode = "rahbaringizdan yangi kod so'rang";
const _generic = "Xatolik yuz berdi. Qayta urinib ko'ring.";

String failureText(ApiFailure failure) => switch (failure) {
  NetworkFailure() => "Internet bilan aloqa yo'q. Qayta urinib ko'ring.",
  UpdateRequiredFailure() => "Ilovaning yangi versiyasini o'rnating.",
  BlockedFailure(:final code) => blockText(code),
  RateLimitedFailure(:final retryAfter) => _rateLimited(retryAfter),
  ValidationFailure(:final field) when field == 'device.publicKey' =>
    "Telefon xavfsizlik kaliti yaroqsiz. Ilovani qayta o'rnatib ko'ring.",
  ValidationFailure() => "Kiritilgan ma'lumot noto'g'ri.",
  DeviceFailure() => "Telefonning xavfsizlik chipi javob bermadi. Qayta urinib ko'ring.",
  StepUpCancelledFailure() => 'Amal tasdiqlanmadi — bajarilmadi.',
  SessionEndedFailure(:final reason) => endReasonText(reason) ?? 'Qayta ulaning.',
  RequestFailure(:final code) => _requestText(code),
  ProtocolFailure() => _generic,
};

String _requestText(String? code) => switch (code) {
  ApiErrorCode.activationInvalid => "Kod noto'g'ri. Tekshirib, qayta kiriting.",
  ApiErrorCode.activationUsed => 'Kod ishlatilgan yoki bekor qilingan — $_askNewCode.',
  ApiErrorCode.activationExpired => "Kod muddati o'tgan — $_askNewCode.",
  ApiErrorCode.activationLocked => "Kod 5 marta noto'g'ri kiritilgani uchun yopildi — $_askNewCode.",
  ApiErrorCode.invalidCredentials => "Maktab kodi, login yoki parol noto'g'ri.",
  ApiErrorCode.leaderCodeOnly =>
    'Direktor va administrator ilovaga parol bilan emas, ulanish kodi bilan ulanadi: Maktab panelida '
        "«Xodimlar va rollar» → o'zingiz → «Ilovaga ulash», so'ng QR kodni skanerlang.",
  ApiErrorCode.directorCodeSelfOnly => "Direktorning ulanish kodini faqat direktorning o'zi oladi.",
  ApiErrorCode.passwordChangeRequired => 'Vaqtinchalik parolni avval Maktab panelida almashtiring.',
  ApiErrorCode.stepUpRequired || ApiErrorCode.stepUpInvalid => 'Amalni barmoq izi yoki PIN bilan qayta tasdiqlang.',
  ApiErrorCode.mobileLeaderOnly =>
    "Bu bo'lim rahbar rejimida. Rahbar rejimi uchun ilovani Maktab panelidan olingan ulanish kodi bilan ulang.",
  _ => _generic,
};

String _rateLimited(Duration? retryAfter) {
  final minutes = retryAfter == null ? null : (retryAfter.inSeconds / 60).ceil();
  return minutes == null || minutes < 1
      ? "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring."
      : "Juda ko'p urinish. $minutes daqiqadan keyin qayta urinib ko'ring.";
}

/// To'siq ekrani (TZ E31) — sessiya saqlanadi.
String blockText(String code) => switch (code) {
  ApiErrorCode.appDisabled => "Ilova maktabingizda vaqtincha o'chirilgan. Maktab paneli ishlayveradi.",
  ApiErrorCode.mobilePanelOnly => "Ish joyingiz — Maktab paneli. Ilova fan o'qituvchilari va sinf rahbarlari uchun.",
  ApiErrorCode.mobileNoAssignment =>
    'Sizga hali sinf yoki dars yuklamasi biriktirilmagan. Rahbaringizga murojaat qiling.',
  ApiErrorCode.schoolSuspended => "Maktab xizmati vaqtincha to'xtatilgan.",
  ApiErrorCode.staffInactive => 'Hisobingiz faol emas. Rahbaringizga murojaat qiling.',
  _ => _generic,
};

/// Ulanish ekranidagi izoh: nega qayta ulanish kerak. Xodim o'zi chiqqan bo'lsa — izoh yo'q.
String? endReasonText(SessionEndReason reason) => switch (reason) {
  SessionEndReason.revoked => 'Ilovadan chiqarildingiz (rahbar chiqardi yoki parol almashdi). Qayta ulaning.',
  SessionEndReason.expired => 'Sessiya muddati tugadi. Qayta ulaning.',
  SessionEndReason.deviceMismatch => 'Bu telefon kaliti sessiyaga mos emas. Qayta ulaning.',
  SessionEndReason.remoteWipe => 'Ilovadan chiqarildingiz. Qayta ulaning.',
  SessionEndReason.accountDeleted => "Hisobingizni o'chirish so'rovi yuborildi.",
  SessionEndReason.lockFailed =>
    "PIN kod ${PinPolicy.maxFailures} marta noto'g'ri kiritildi — xavfsizlik uchun ilovadan chiqarildingiz. Qayta ulaning.",
  SessionEndReason.lockUnavailable =>
    "Ilova qulfi ma'lumoti topilmadi — xavfsizlik uchun ilovadan chiqarildingiz. Qayta ulaning va yangi PIN o'rnating.",
  SessionEndReason.signedOut || SessionEndReason.notSignedIn => null,
};
