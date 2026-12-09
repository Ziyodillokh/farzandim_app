// Xodim ismi: maktablarda F.I.Sh. («Familiya Ism Otasining ismi») tartibi qabul qilingan, lekin ayrim
// yozuvlar (masalan, demo maktab) «Ism Familiya» tartibida keladi. Familiya -ov/-ova/-ev/-eva
// qo'shimchasidan taniladi; aniqlab bo'lmasa F.I.Sh. tartibi olinadi.

final _surnameSuffix = RegExp(r'(?:ov|ova|ev|eva)$', caseSensitive: false);

/// «Eva» kabi qisqa ismlar familiya deb olinmasin.
const _minSurnameLength = 4;

bool _looksLikeSurname(String word) => word.length >= _minSurnameLength && _surnameSuffix.hasMatch(word);

/// To'liq ismdan salomlashuv uchun ism: «Rahimova Nigora» va «Nigora Rahimova» → «Nigora».
String givenName(String fullName) {
  final words = fullName.split(' ').where((w) => w.isNotEmpty).toList();
  if (words.length < 2) return words.firstOrNull ?? '';
  if (!_looksLikeSurname(words[0]) && _looksLikeSurname(words[1])) return words[0];
  return words[1];
}
