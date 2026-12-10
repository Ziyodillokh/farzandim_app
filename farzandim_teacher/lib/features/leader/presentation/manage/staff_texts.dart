// «Boshqaruv» → xodimlar (D12–D14) matnlari (o'zbek, lotin): rol, sinf va fanlar, ulanish kodi, xatolar.
//
// «Ustoz kafolati»: hech bir matnda bitta o'qituvchining faollik soni yo'q.

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/homework/presentation/homework_texts.dart' show subjectLabel;
import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart' show idempotencyInProgress;
import 'package:farzandim_teacher/features/leader/domain/leader_staff.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:parvoz_core/parvoz_core.dart';

// ─── Xodimlar (D12, D13) ───────────────────────────────────────────────

String roleLabel(String role) => switch (role) {
  StaffRole.director => 'Direktor',
  StaffRole.admin => 'Admin',
  StaffRole.homeroom => 'Sinf rahbari',
  StaffRole.teacher => "O'qituvchi",
  StaffRole.duty => 'Navbatchi',
  StaffRole.psychologist => 'Psixolog',
  StaffRole.accountant => 'Buxgalter',
  _ => 'Xodim',
};

/// Ko'pi bilan shuncha sinf nomi yoziladi, qolgani «+2».
const int _namedClasses = 3;

String _classes(List<String> names) {
  final shown = names.take(_namedClasses).map(classLabel).join(', ');
  return names.length > _namedClasses ? '$shown$nbsp+${names.length - _namedClasses}' : shown;
}

/// Ro'yxat izohi: «6-B rahbari · Matematika o'qituvchisi», «Navbatchi · Fizika».
String staffSubtitle(StaffListItem item) {
  final role = roleLabel(item.role);
  final position = item.position.trim();
  final head = item.role == StaffRole.homeroom && item.classNames.isNotEmpty
      ? '${_classes(item.classNames)} rahbari'
      : item.role == StaffRole.teacher && item.classNames.isNotEmpty
      ? _classes(item.classNames)
      : role;
  final tail = position.isEmpty || position.toLowerCase() == role.toLowerCase() ? null : position;
  return [head, ?tail].join(dot);
}

/// Holat belgisi: to'xtatilgan, ulanmagan yoki faol (ilovada).
({String label, GChipKind kind}) staffStatus({required bool active, required bool appConnected}) {
  if (!active) return (label: "To'xtatilgan", kind: GChipKind.sos);
  if (!appConnected) return (label: 'Ulanmagan', kind: GChipKind.warn);
  return (label: 'Faol', kind: GChipKind.ok);
}

/// Varaqdagi vakolat qatori: «6-B · Sinf rahbari», «7-A · Matematika».
String homeroomTitle(String className) => '${classLabel(className)}${dot}Sinf rahbari';

String teachingTitle(TeachingLine line) {
  final subject = line.subject;
  final name = line.className.isEmpty ? 'Sinf' : classLabel(line.className);
  return '$name$dot${subject == null ? "Fan ko'rsatilmagan" : subjectLabel(subject)}';
}

const homeroomRights = "Davomat, erta ketish, e'lon";
const teachingRights = 'Uy ishi, ota-ona xabarlari';

/// Lavozim (server majburiy): o'qituvchi — fan bilan («Matematika o'qituvchisi»), sinf rahbari — «Sinf rahbari».
String draftPosition(String role, String? subject) => switch (role) {
  StaffRole.homeroom => 'Sinf rahbari',
  _ when subject != null => "${subjectLabel(subject)} o'qituvchisi",
  _ => "O'qituvchi",
};

/// Kod muddati: «13-dekabr, 10:15 gacha».
String inviteExpiryText(InviteCode code) =>
    '${leaderDayMonth(code.expiresAt)}, ${tashkentClock(code.expiresAt)}${nbsp}gacha';

/// Xodim amallaridagi xato.
String staffFailureText(ApiFailure failure) => switch (failure) {
  NetworkFailure() => "Javob kelmadi — amal bajarilgan bo'lishi mumkin. Ro'yxatni yangilab tekshiring.",
  RequestFailure(code: idempotencyInProgress) => "So'rov hali bajarilmoqda — birozdan so'ng ro'yxatni yangilang.",
  ValidationFailure(:final field) when field == 'phone' => "Telefon raqami noto'g'ri: +998 va 9 ta raqam.",
  ValidationFailure(:final field) when field == 'fullName' => 'Ism familiyani yozing (80 belgigacha).',
  ValidationFailure(:final field) when field == 'classIds' => "Sinflar topilmadi — ro'yxatni yangilab, qayta tanlang.",
  ValidationFailure(:final field) when field == 'role' => "Bu rolni faqat Maktab panelida qo'shish mumkin.",
  ValidationFailure(:final field) when field == 'reason' => 'Sababni yozing (300 belgigacha).',
  RequestFailure(code: ApiErrorCode.totpSetupRequired) =>
    'Rahbarga kod berishdan oldin u Maktab panelida ikki bosqichli himoyani yoqishi kerak.',
  RequestFailure(statusCode: 409, :final message) when message == 'homeroom' =>
    'Tanlangan sinfda sinf rahbari bor — boshqa sinfni tanlang yoki panelda almashtiring.',
  RequestFailure(statusCode: 409) => "Xodim holati o'zgargan — varaqni yangilang.",
  RequestFailure(statusCode: 404) => "Xodim topilmadi — ro'yxatni yangilang.",
  RequestFailure(statusCode: 403, code: ApiErrorCode.forbidden) => "Bu amal uchun huquqingiz yo'q.",
  _ => failureText(failure),
};
