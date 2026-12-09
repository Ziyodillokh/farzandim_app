// Maktab vaqti — Toshkent (UTC+5, yozgi vaqt yo'q). Server sanalari (`YYYY-MM-DD`) va soatlari (`HH:MM`) shu bo'yicha;
// telefon soat mintaqasi boshqacha bo'lishi mumkin, shuning uchun hisob doim UTC dan qilinadi.

const Duration tashkentOffset = Duration(hours: 5);

/// Toshkent devor soati (UTC maydonlarida): `.hour`, `.minute` — Toshkent bo'yicha.
DateTime tashkentWallClock(DateTime instant) => instant.toUtc().add(tashkentOffset);

/// Bugungi maktab kuni `YYYY-MM-DD`.
String tashkentDayKey(DateTime instant) {
  final wall = tashkentWallClock(instant);
  String two(int value) => value.toString().padLeft(2, '0');
  return '${wall.year.toString().padLeft(4, '0')}-${two(wall.month)}-${two(wall.day)}';
}

/// `HH:MM` → kun boshidan daqiqalar.
int hhmmMinutes(String hhmm) {
  final parts = hhmm.split(':');
  return int.parse(parts[0]) * 60 + int.parse(parts[1]);
}

/// Bugun [hhmm] (Toshkent) gacha qolgan vaqt; o'tgan bo'lsa — manfiy. Ekranda: «17 daq», «45 daq qoldi».
Duration untilTashkentTime(String hhmm, DateTime now) {
  final wall = tashkentWallClock(now);
  final nowSeconds = wall.hour * 3600 + wall.minute * 60 + wall.second;
  return Duration(seconds: hhmmMinutes(hhmm) * 60 - nowSeconds);
}

/// Qolgan butun daqiqalar (yuqoriga yaxlitlangan, o'tgan bo'lsa — 0): 16 daq 40 s → 17.
int minutesLeftUntil(String hhmm, DateTime now) {
  final seconds = untilTashkentTime(hhmm, now).inSeconds;
  return seconds <= 0 ? 0 : (seconds + 59) ~/ 60;
}
