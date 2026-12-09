// Server enum'lari — `SCREAMING_SNAKE` (`LEFT_EARLY`, `IN_CLASS`); ilovada oddiy Dart enum (`leftEarly`, `inClass`).
// Ikkalasi bitta qoida bilan o'giriladi — har enum uchun alohida jadval yozilmaydi.

final RegExp _upper = RegExp('[A-Z]');

extension WireName on Enum {
  /// Serverdagi nomi: `leftEarly` → `LEFT_EARLY`.
  String get wire => name.replaceAllMapped(_upper, (match) => '_${match[0]}').toUpperCase();
}

/// Server qiymatidan enum; noma'lum yoki satr emas — `null` (chaqiruvchi xato yoki zaxira qiymatni tanlaydi).
T? enumFromWire<T extends Enum>(List<T> values, Object? wire) {
  if (wire is! String) return null;
  for (final value in values) {
    if (value.wire == wire) return value;
  }
  return null;
}
