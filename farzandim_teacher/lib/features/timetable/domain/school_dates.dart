// Maktab kunlari (`YYYY-MM-DD`, Toshkent) ustida hisob: hafta kuni, kun qo'shish, hafta boshi. Telefon soat mintaqasiga
// bog'liq bo'lmasligi uchun sana UTC yarim tunida olinadi.

final _dayKeyShape = RegExp(r'^\d{4}-\d{2}-\d{2}$');

/// `2026-12-14` → UTC sana; noto'g'ri satr — `null`.
DateTime? parseDayKey(String key) {
  if (!_dayKeyShape.hasMatch(key)) return null;
  final parts = key.split('-').map(int.parse).toList();
  final date = DateTime.utc(parts[0], parts[1], parts[2]);
  return date.month == parts[1] && date.day == parts[2] ? date : null;
}

String dayKeyOf(DateTime date) {
  String two(int value) => value.toString().padLeft(2, '0');
  return '${date.year.toString().padLeft(4, '0')}-${two(date.month)}-${two(date.day)}';
}

/// Noto'g'ri satr o'zgarishsiz qaytadi.
String addDays(String key, int days) {
  final date = parseDayKey(key);
  return date == null ? key : dayKeyOf(date.add(Duration(days: days)));
}

/// ISO hafta kuni: dushanba — 1 (noto'g'ri satr — 0).
int isoWeekdayOf(String key) => parseDayKey(key)?.weekday ?? 0;

/// Shu sana tushgan haftaning dushanbasi.
String weekStartOf(String key) {
  final weekday = isoWeekdayOf(key);
  return weekday == 0 ? key : addDays(key, 1 - weekday);
}

/// Ikki sana orasidagi kunlar (`to` − `from`).
int daysBetween(String from, String to) {
  final a = parseDayKey(from);
  final b = parseDayKey(to);
  return a == null || b == null ? 0 : b.difference(a).inDays;
}
