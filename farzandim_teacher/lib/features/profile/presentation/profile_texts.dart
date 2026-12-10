// Profil matnlari (o'zbek, lotin): lavozim, sokin soatlar. Vaqt oralig'i («19:00–07:30») chiziqcha yonida bo'linmaydi.

import 'package:farzandim_teacher/features/profile/domain/notify_settings.dart';
import 'package:parvoz_core/parvoz_core.dart';

const _wj = '⁠';

/// Server rollari (`STAFF_ROLES`) — panel bilan bir xil nomlar.
String staffRoleLabel(String role) => switch (role) {
  'DIRECTOR' => 'Direktor',
  'ADMIN' => 'Administrator',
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

/// «Maktab: 19:00–07:30, yakshanba va bayramlar · Siz qo'shgan: 21:00–07:00».
String quietSummary(NotifySettings settings) {
  final days = [if (settings.quietSunday) 'yakshanba', if (settings.quietHolidays) 'bayramlar'];
  final school =
      'Maktab: ${quietWindowText(settings.schoolFrom, settings.schoolTo)}'
      '${days.isEmpty ? '' : ', ${days.join(' va ')}'}';
  final (ownFrom, ownTo) = (settings.ownFrom, settings.ownTo);
  return ownFrom == null || ownTo == null ? school : "$school · Siz qo'shgan: ${quietWindowText(ownFrom, ownTo)}";
}

String urgentSubtitle({required bool enabled}) =>
    enabled ? 'Sokin vaqtda ham shoshilinch bildirishnomalar keladi' : 'Sokin vaqtda bildirishnoma kelmaydi';
