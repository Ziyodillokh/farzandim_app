// 1-dars yo'qlamasi ekranining matnlari va ranglari (E23, E23·b): belgilar, to'siq sabablari, xatolar. O'zbek (lotin).

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/data/roll_call_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:flutter/widgets.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Shu matn o'lchamidan boshlab: ism ikki qatorgacha, belgilar tugmalari ustma-ust (bir qatorga sig'maydi).
const double rollCallLargeText = 1.3;

/// Yirik sarlavhalar shundan ortiq kattalashmaydi — eng uzun so'z («yuborilmoqda») bir qatorga sig'sin.
const double rollCallHeadingScale = 1.5;

/// Bo'lim sarlavhasi soni bilan: «Eshikdan kirganlar · 27». Son oxirgi so'zga bo'linmas bo'shliq bilan
/// yopishtirilgan — qator so'zlar orasida bo'linadi, son hech qachon yolg'iz qolmaydi.
String titleWithCount(String title, int count) => '$title\u00A0·\u00A0$count';

/// Katta shrift yoqilganmi (tizim sozlamasi).
bool isLargeText(BuildContext context) => MediaQuery.textScalerOf(context).scale(1) > rollCallLargeText;

extension RollCallOutcomeLabel on RollCallOutcome {
  String get label => switch (this) {
    RollCallOutcome.inClass => 'Darsda',
    RollCallOutcome.late => 'Kechikdi',
    RollCallOutcome.absent => 'Kelmadi',
    RollCallOutcome.notInClass => "Darsda yo'q",
    RollCallOutcome.excused => 'Sababli',
  };

  GHue get hue => switch (this) {
    RollCallOutcome.inClass => GHue.green,
    RollCallOutcome.late => GHue.orange,
    RollCallOutcome.absent => GHue.rose,
    RollCallOutcome.notInClass => GHue.gold,
    RollCallOutcome.excused => GHue.sky,
  };
}

/// «Tasdiqlash · 2 kelmadi».
String confirmLabel(int absent) => absent == 0 ? "Tasdiqlash · kelmagan yo'q" : 'Tasdiqlash · $absent kelmadi';

/// Sarlavhadagi soat: «17 daq»; oyna yopilgan — «Yopildi».
String minutesLeftLabel(int minutes) => minutes > 0 ? '$minutes daq' : 'Yopildi';

/// «6-B · 1-dars · 08:30».
String rollCallMeta(RollCall rollCall) => '${rollCall.className} · ${rollCall.periodNo}-dars · ${rollCall.lessonStart}';

/// «Familiya Ism» → «FI» (avatar).
String initialsOf(String name) {
  final parts = name.split(' ').where((part) => part.isNotEmpty).take(2);
  final letters = parts.map((part) => part.characters.first.toUpperCase()).join();
  return letters.isEmpty ? '•' : letters;
}

typedef BlockText = ({String title, String body, GIconData icon});

BlockText rollCallBlockText(RollCallBlock block) => switch (block) {
  RollCallBlock.off => (
    title: "Yo'qlama yoqilmagan",
    body: "Maktabingizda 1-dars yo'qlamasi yoqilmagan — «kelmadi» xabari eshik ma'lumotidan yuboriladi.",
    icon: GIcons.prohibit,
  ),
  RollCallBlock.notOpen => (
    title: "Yo'qlama hali ochilmagan",
    body: "Yo'qlama 1-dars boshlanganda ochiladi — o'shanda bildirishnoma keladi.",
    icon: GIcons.clock,
  ),
  RollCallBlock.closed => (
    title: "Yo'qlama vaqti tugadi",
    body: "Oyna yopildi — «kelmadi» xabari eshik ma'lumotidan yuboriladi.",
    icon: GIcons.clockCountdown,
  ),
  RollCallBlock.taken => (
    title: "Yo'qlama allaqachon olingan",
    body: "Bu sinf yo'qlamasi bugun tasdiqlangan.",
    icon: GIcons.checkCircle,
  ),
  RollCallBlock.missing => (
    title: "Bu yo'qlama sizda yo'q",
    body:
        "Oynasi hali ochilmagan yoki yopilgan, yoxud bu sinf yo'qlamasini boshqa xodim oladi (masalan, o'rinbosar "
        'tayinlangan).',
    icon: GIcons.info,
  ),
};

/// Yuborish xatosi (tahrirga qaytganda): 400 — ro'yxat yangilangan; boshqasi — umumiy matn.
String sendFailureText(ApiFailure failure) => failure is ValidationFailure
    ? "Ro'yxat yangilandi — oraliqda o'quvchi eshikdan kirgan. Belgilarni tekshirib, qayta tasdiqlang."
    : "Yo'qlama yuborilmadi. ${failureText(failure)}";
