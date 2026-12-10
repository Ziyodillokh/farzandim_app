// Rahbar «Xabarlar»i matnlari (o'zbek, lotin; dizayn D06–D09). «Ustoz kafolati»: ustoz ismi faqat u o'zi bildirgan
// suhbatda («Tosheva M. yubordi» — server shu suhbat uchun beradi); ustozlar bo'yicha son, reyting yoki faollik yo'q.
//
// Bo'linmaydigan bo'laklar: «Tosheva M.», «612 / 648», «7-A» (U+00A0, U+2060 — `classLabel`).

import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart' show idempotencyInProgress;
import 'package:farzandim_teacher/features/leader/domain/announcement_reach.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show classLabel, tashkentClock;
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart' show listTimeText;
import 'package:parvoz_core/parvoz_core.dart';

const _nbsp = '\u00A0';

/// Rahbar javobi uchun tezkor javoblar (D07). Bosilganda maydonga qo'yiladi — tahrir qilib yuboriladi.
const leaderQuickReplies = [
  'Qabulga taklif qilamiz — sizga qulay vaqtni yozing.',
  "Ko'rib chiqamiz va sizga xabar beramiz.",
  'Rahmat, xabaringiz qabul qilindi.',
];

/// «Tosheva Malika» → «Tosheva M.» (bitta so'z bo'lsa — o'zi).
String shortPersonName(String fullName) {
  final words = fullName.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();
  if (words.length < 2) return fullName.trim();
  return '${words.first}$_nbsp${words[1][0]}.';
}

/// Ro'yxatda: «Tosheva M. yubordi · 09:40» (kecha — «Kecha», undan oldin — sana).
String escalatedByLine(String teacherName, DateTime at, DateTime now) =>
    '${shortPersonName(teacherName)} yubordi · ${listTimeText(at, now)}';

/// Suhbat tepasidagi izohda: «Tosheva M. yubordi» — qisqa ism, gap ichida ham bo'linmaydi.
String escalatedByTitle(String teacherName) => '${shortPersonName(teacherName)} yubordi';

String _two(int value) => value.toString().padLeft(2, '0');

/// Bugun — «10:55», boshqa kun — «12.12 · 10:55» (Toshkent vaqti; sana va soat bir-biridan ajralmaydi).
String tashkentMoment(DateTime instant, DateTime now) {
  final wall = tashkentWallClock(instant);
  final today = tashkentWallClock(now);
  final sameDay = wall.year == today.year && wall.month == today.month && wall.day == today.day;
  return sameDay
      ? tashkentClock(instant)
      : '${_two(wall.day)}.${_two(wall.month)}$_nbsp·$_nbsp${tashkentClock(instant)}';
}

/// Kimga: «Butun maktab», «7-A, 6-B», «Barcha xodimlar»; o'quvchilar ilovasida ham bo'lsa — qo'shimcha.
String audienceText(AnnouncementTarget target, List<String> classNames, {required bool includeStudents}) {
  final base = switch (target) {
    AnnouncementTarget.school => 'Butun maktab',
    AnnouncementTarget.classes => classNames.isEmpty ? 'Sinflar' : classNames.map(classLabel).join(', '),
    AnnouncementTarget.staff => 'Barcha xodimlar',
  };
  return target.toGuardians && includeStudents ? "$base · o'quvchilarga ham" : base;
}

/// Qachon: «Tanaffusda · 10:55» (rejalashtirilgan) yoki «Yuborildi · 10:55».
String announcementWhen(Announcement announcement, DateTime now) {
  final at = announcement.at;
  final label = announcement.isScheduled ? 'Tanaffusda' : 'Yuborildi';
  return at == null ? label : '$label · ${tashkentMoment(at, now)}';
}

/// Qamrov: vasiylarga — «612 / 648 yetkazildi · 400 o'qidi», rejalashtirilgan — «648 oluvchi»; xodimlarga — «54 xodim».
String? announcementReach(Announcement announcement) {
  final stats = announcement.stats;
  if (stats != null) {
    if (announcement.isScheduled) return '${stats.recipients}${_nbsp}oluvchi';
    return "${stats.delivered}$_nbsp/$_nbsp${stats.recipients} yetkazildi · ${stats.read}${_nbsp}o'qidi";
  }
  final recipients = announcement.recipients;
  return recipients == null ? null : '$recipients${_nbsp}xodim';
}

/// Tasdiq varag'idagi «Qachon» (server hal qiladi; tanlov yo'q). [reach] — server hisobi (yuklanmagan yoki xato bo'lsa —
/// `null`, umumiy qoida): ota-onalarga «Tanaffusda · 08:45» yoki «Hozir», xodimlarga — har biriga o'z tanaffusida.
/// «Shoshilinch» har doim darhol ketadi — tanaffus vaqti e'tiborsiz.
String draftWhenText(
  AnnouncementTarget target, {
  required bool urgent,
  AnnouncementReach? reach,
  DateTime? now,
}) {
  if (urgent) return 'Darhol — dars va sokin soatda ham';
  return switch (reach) {
    GuardianReach(:final breakAt?) => 'Tanaffusda · ${tashkentMoment(breakAt, now ?? DateTime.now())}',
    GuardianReach() => 'Hozir',
    StaffReach() => "Lentada darhol, push — har biriga o'z tanaffusida",
    null when target.toGuardians => "Birinchi tanaffusda (dars bo'lmasa — darhol)",
    null => 'Lentada darhol, push — dars tugagach',
  };
}

/// Varaqda kimga yetadi: «312 ota-ona · 540 o'quvchi» (o'quvchilar — faqat ularga ham yuborilsa), xodimlarga —
/// «54 xodim». Son va so'z bo'linmaydi.
String reachWho(AnnouncementReach reach) => switch (reach) {
  StaffReach(:final staff) => '$staff${_nbsp}xodim',
  GuardianReach(:final guardians, :final students, includeStudents: true) =>
    "$guardians${_nbsp}ota-ona · $students${_nbsp}o'quvchi",
  GuardianReach(:final guardians) => '$guardians${_nbsp}ota-ona',
};

/// Ota-onalarga qanday yetadi: «280 ilovada, 32 SMS» (xodimlarga yoki oluvchi yo'q bo'lsa — `null`).
String? reachChannels(AnnouncementReach reach) => switch (reach) {
  GuardianReach(:final linked, :final sms) when linked + sms > 0 => [
    if (linked > 0) '$linked${_nbsp}ilovada',
    if (sms > 0) '$sms${_nbsp}SMS',
  ].join(', '),
  _ => null,
};

/// Yuborilgandan keyingi xabar.
String sentText(Announcement? announcement, DateTime now) {
  if (announcement == null) return "E'lon yuborildi.";
  final at = announcement.scheduledAt;
  if (announcement.isScheduled && at != null) return "E'lon tanaffusda yuboriladi · ${tashkentMoment(at, now)}.";
  return announcement.target.toGuardians ? "E'lon yuborildi." : "E'lon xodimlarga yuborildi.";
}

/// Yuborishdagi xato: server sababini rahbar tushunadigan qilib; boshqalari — umumiy matn ([fallback]).
String sendFailureText(ApiFailure failure, String Function(ApiFailure) fallback) => switch (failure) {
  // Javob kelmadi — e'lon ketgan bo'lishi mumkin: rahbar avval ro'yxatni ko'rsin (qayta yuborilsa ham o'sha kalit bilan).
  NetworkFailure() =>
    "Javob kelmadi — e'lon yuborilgan bo'lishi mumkin. Qayta yuborishdan oldin «Xabarlar»dagi ro'yxatni tekshiring.",
  RequestFailure(code: idempotencyInProgress) =>
    "E'lon hali yuborilmoqda — birozdan so'ng «Xabarlar»dagi ro'yxatni tekshiring.",
  RequestFailure(code: 'URGENT_DIRECTOR_ONLY') => "Shoshilinch e'lonni faqat direktor yuboradi.",
  ValidationFailure(:final message) when message.contains('noRecipients') =>
    "Maktabda boshqa faol xodim yo'q — e'lonni oladigan hech kim topilmadi.",
  // Sxema: «classIds: …»; ro'yxat tekshiruvi: «audience.classIds» (maydonsiz).
  ValidationFailure(:final field, :final message) when field == 'classIds' || message.contains('classIds') =>
    "Tanlangan sinflar topilmadi — ro'yxatni yangilab, qayta tanlang.",
  RequestFailure(statusCode: 403) => "Bu e'lonni yuborishga huquqingiz yo'q.",
  _ => fallback(failure),
};

/// Ustoz bildirgan suhbatlar — faqat direktorga (admin ko'rmaydi: suhbatni adresat direktor bilan ulashadi).
const escalationsDirectorOnly = "Ustozlar rahbariyatga bildirgan suhbatlarni faqat direktor ko'radi va javob yozadi.";

String targetTitle(AnnouncementTarget target) => switch (target) {
  AnnouncementTarget.school => 'Butun maktab',
  AnnouncementTarget.classes => 'Sinflar',
  AnnouncementTarget.staff => 'Xodimlar',
};

String targetSubtitle(AnnouncementTarget target) => switch (target) {
  AnnouncementTarget.school => 'Barcha ota-onalar',
  AnnouncementTarget.classes => 'Tanlangan sinflar ota-onalari',
  AnnouncementTarget.staff => 'Barcha faol xodimlar, sizdan tashqari',
};

/// Formadagi «Qachon» izohi (tanlov yo'q — server hal qiladi).
String whenExplanation(AnnouncementTarget target, {required bool urgent}) {
  if (urgent) return 'Shoshilinch — darhol yuboriladi, dars va sokin soatda ham.';
  if (target.toGuardians) {
    return "Ota-onalarga dars paytida bormaydi: birinchi tanaffusda yuboriladi (dars bo'lmasa — darhol).";
  }
  return "Xodimlar lentasida darhol ko'rinadi, push — dars tugagach.";
}

/// Sinflar tartibi: «5-A», «5-B», «10-A» (raqam bo'yicha, keyin harf).
int compareClassNames(String a, String b) {
  int grade(String name) => int.tryParse(RegExp(r'^\d+').stringMatch(name) ?? '') ?? 1 << 20;
  final byGrade = grade(a).compareTo(grade(b));
  return byGrade != 0 ? byGrade : a.compareTo(b);
}
