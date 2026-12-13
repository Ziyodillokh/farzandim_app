// Profil matnlari (o'zbek, lotin): lavozim, sokin soatlar. Vaqt oralig'i («19:00–07:30») chiziqcha yonida bo'linmaydi.

import 'package:farzandim_teacher/features/profile/domain/notify_settings.dart';
import 'package:parvoz_core/parvoz_core.dart';

const _wj = '⁠';

/// Server rollari (`STAFF_ROLES`) — panel bilan bir xil nomlar.
String staffRoleLabel(String role) => switch (role) {
  'DIRECTOR' => 'Direktor',
  'ADMIN' => 'Administrator',
  'ACADEMIC_DEPUTY' => 'Zavuch',
  'HOMEROOM' => 'Sinf rahbari',
  'PSYCHOLOGIST' => 'Psixolog',
  'DUTY' => 'Navbatchi',
  'ACCOUNTANT' => 'Buxgalter',
  _ => "O'qituvchi",
};

/// Sarlavha ostidagi qator: rahbar — «Direktor · 24-maktab» (lavozim yozilgan bo'lsa — o'shasi); boshqalar — maktab.
String profileSubtitle(StaffMe me) {
  final position = me.position?.trim();
  final role = position == null || position.isEmpty ? staffRoleLabel(me.role) : position;
  return [if (me.isLeader) role, if (me.schoolName.isNotEmpty) me.schoolName].join(' · ');
}

/// «19:00–07:30».
String quietWindowText(String from, String to) => '$from$_wj–$_wj$to';

/// Maktab sokin vaqti: «19:00–07:30, yakshanba va bayramlar».
String schoolQuietText(NotifySettings settings) {
  final days = [if (settings.quietSunday) 'yakshanba', if (settings.quietHolidays) 'bayramlar'];
  final window = quietWindowText(settings.schoolFrom, settings.schoolTo);
  return days.isEmpty ? window : '$window, ${days.join(' va ')}';
}

/// O'z oynasi: «21:00–07:00 · maktabnikiga qo'shiladi»; yo'q bo'lsa — shuni aytadi.
String ownQuietText(NotifySettings settings) {
  final (from, to) = (settings.ownFrom, settings.ownTo);
  if (from == null || to == null) return "Qo'shilmagan — faqat maktab sokin vaqti";
  return "${quietWindowText(from, to)} · maktabnikiga qo'shiladi";
}

/// «21:00 dan ertasi kuni 07:00 gacha» (tun yarmidan o'tsa) yoki «13:00 dan 14:00 gacha».
String quietRangeText(QuietWindow window) => crossesMidnight(window)
    ? '${window.from} dan ertasi kuni ${window.to} gacha'
    : '${window.from} dan ${window.to} gacha';

/// O'z oynasini saqlash xatosi — varaq ichida ko'rsatiladi.
String quietSaveFailureText(ApiFailure failure, String Function(ApiFailure) fallback) => switch (failure) {
  ValidationFailure() || RequestFailure(statusCode: 400) =>
    "Server vaqtni qabul qilmadi: boshlanishi va tugashi SS:DD ko'rinishida va har xil bo'lsin.",
  _ => fallback(failure),
};

String urgentSubtitle({required bool enabled}) =>
    enabled ? 'Sokin vaqtda ham shoshilinch bildirishnomalar keladi' : 'Sokin vaqtda bildirishnoma kelmaydi';
