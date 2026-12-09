// «Xabarlar» matnlari va ranglari — panel bilan bir xil (`school-panel/src/i18n/uz/inbox.ts`).

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';

String topicLabel(ParentTopic topic) => switch (topic) {
  ParentTopic.absence => 'Darsga kelmaydi',
  ParentTopic.earlyPickup => 'Erta olib ketish',
  ParentTopic.homework => 'Uy vazifasi',
  ParentTopic.progress => "O'zlashtirish",
  ParentTopic.meeting => 'Uchrashuv',
  ParentTopic.behavior => 'Xulq-atvor',
  ParentTopic.wellbeing => 'Kayfiyat va holat',
  ParentTopic.bullying => 'Bulling xavotiri',
  ParentTopic.advice => 'Maslahat',
  ParentTopic.payment => "To'lov",
  ParentTopic.document => "Hujjat / ma'lumotnoma",
  ParentTopic.suggestion => 'Taklif',
  ParentTopic.problem => 'Muammo',
  ParentTopic.thanks => 'Minnatdorchilik',
  ParentTopic.extraLesson => "Qo'shimcha dars",
  ParentTopic.other => 'Boshqa',
};

GHue topicHue(ParentTopic topic) => switch (topic) {
  ParentTopic.absence => GHue.orange,
  ParentTopic.earlyPickup || ParentTopic.payment => GHue.gold,
  ParentTopic.homework || ParentTopic.extraLesson => GHue.teal,
  ParentTopic.progress || ParentTopic.suggestion => GHue.blue,
  ParentTopic.meeting || ParentTopic.advice => GHue.sky,
  ParentTopic.behavior || ParentTopic.bullying || ParentTopic.problem => GHue.rose,
  ParentTopic.wellbeing || ParentTopic.thanks => GHue.green,
  ParentTopic.document || ParentTopic.other => GHue.slate,
};

String relationLabel(GuardianRelation relation) => switch (relation) {
  GuardianRelation.mother => 'onasi',
  GuardianRelation.father => 'otasi',
  GuardianRelation.grandparent => 'buvisi / bobosi',
  GuardianRelation.other => 'vasiysi',
};

/// «Aziza · 6-B» (sinf bo'lmasa — faqat ism).
String studentLine(ParentThread thread) =>
    thread.className.isEmpty ? thread.studentName : '${thread.studentName} · ${thread.className}';

/// Ism-familiyaning bosh harflari (avatar uchun), ko'pi bilan ikkita.
String initialsOf(String name) {
  final letters = name.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).take(2).map((w) => w[0]);
  return letters.join().toUpperCase();
}

/// Avatar rangi ism bo'yicha barqaror (har ochilganda bir xil).
GHue avatarHue(String name) {
  const hues = [GHue.orange, GHue.teal, GHue.rose, GHue.blue, GHue.gold, GHue.sky, GHue.green];
  return hues[name.codeUnits.fold<int>(0, (sum, c) => sum + c) % hues.length];
}

String _two(int value) => value.toString().padLeft(2, '0');

String clockText(DateTime at) {
  final local = at.toLocal();
  return '${_two(local.hour)}:${_two(local.minute)}';
}

bool _sameDay(DateTime a, DateTime b) => a.year == b.year && a.month == b.month && a.day == b.day;

/// Ro'yxatdagi vaqt: bugun — soat, kecha — «Kecha», undan oldin — sana.
String listTimeText(DateTime at, DateTime now) {
  final local = at.toLocal();
  if (_sameDay(local, now)) return clockText(local);
  if (_sameDay(local, now.subtract(const Duration(days: 1)))) return 'Kecha';
  return '${_two(local.day)}.${_two(local.month)}';
}

/// Yozishmadagi kun ajratgichi.
String dayText(DateTime at, DateTime now) {
  final local = at.toLocal();
  if (_sameDay(local, now)) return 'Bugun';
  if (_sameDay(local, now.subtract(const Duration(days: 1)))) return 'Kecha';
  final year = local.year == now.year ? '' : '.${local.year}';
  return '${_two(local.day)}.${_two(local.month)}$year';
}

/// Tezkor javoblar (panel `inbox.quick` bilan bir xil). Bosilganda maydonga qo'yiladi — o'qituvchi tahrir qilib yuboradi.
const quickReplies = [
  'Rahmat, xabaringiz qabul qilindi.',
  'Tushunarli, nazoratga olaman va sizga xabar beraman.',
  'Iltimos, maktabga kelib uchrashsak — sizga qulay vaqtni yozing.',
  'Ertaga darslardan keyin batafsil gaplashamiz.',
  "Iliq so'zlaringiz uchun rahmat!",
];
