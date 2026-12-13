// Dars jadvalidagi fan matni (panel `lib/school-subjects.ts` bilan bir xil qoida): Growth Learning kaliti bor 10 fan —
// kalit (`math`), qolgan lug'at fanlari — o'zbekcha nomi («Algebra»), maktab fanlari — o'z nomi. Ekranda kalit o'rniga
// nomi ko'rsatiladi («math» → «Matematika»).

import 'package:farzandim_teacher/features/homework/presentation/homework_texts.dart' show subjectLabel;

/// Growth kaliti → lug'at kaliti (`SchoolSubjectKey`).
const Map<String, String> _growthKeys = {
  'math': 'MATH',
  'native': 'NATIVE',
  'english': 'ENGLISH',
  'russian': 'RUSSIAN',
  'history': 'HISTORY',
  'biology': 'BIOLOGY',
  'chemistry': 'CHEMISTRY',
  'physics': 'PHYSICS',
  'geography': 'GEOGRAPHY',
  'informatics': 'INFORMATICS',
};

/// Jadvalga qo'yiladigan lug'at fanlari (tanlov tartibi). «Boshlang'ich ta'lim» va «Boshqa» — dars nomi emas.
const List<String> timetableBuiltinSubjects = [
  'NATIVE',
  'UZBEK',
  'LITERATURE',
  'RUSSIAN',
  'ENGLISH',
  'FOREIGN_OTHER',
  'MATH',
  'ALGEBRA',
  'GEOMETRY',
  'PHYSICS',
  'CHEMISTRY',
  'BIOLOGY',
  'GEOGRAPHY',
  'HISTORY',
  'LAW',
  'EDUCATION',
  'INFORMATICS',
  'TECHNOLOGY',
  'MUSIC',
  'ART',
  'DRAWING',
  'PHYSICAL_EDUCATION',
  'DEFENSE',
  'ECONOMICS',
];

/// Boshlang'ich sinf o'qituvchisi (deyarli hamma fanni o'tadi).
const primarySubjectKey = 'PRIMARY';

/// Bir-birini qoplaydigan fanlar (server `subjectKeysOf`): «Matematika» darsini «Algebra» o'qituvchisi ham o'tadi.
const Map<String, List<String>> _related = {
  'MATH': ['MATH', 'ALGEBRA', 'GEOMETRY'],
  'ALGEBRA': ['ALGEBRA', 'MATH'],
  'GEOMETRY': ['GEOMETRY', 'MATH'],
  'NATIVE': ['NATIVE', 'UZBEK'],
  'UZBEK': ['UZBEK', 'NATIVE'],
};

List<String> relatedSubjectKeys(String key) => _related[key] ?? [key];

/// Nomni solishtirish kaliti (server `normalizeText`): kichik harf, tutuq belgilari bitta, bo'shliqlar yig'ilgan.
String subjectNameKey(String text) =>
    text.trim().toLowerCase().replaceAll(RegExp('[ʻʼ‘’`´]'), "'").replaceAll(RegExp(r'\s+'), ' ');

final Map<String, String> _keyByName = {
  for (final key in [...timetableBuiltinSubjects, primarySubjectKey]) subjectNameKey(subjectLabel(key)): key,
};

/// Jadval matni → lug'at kaliti (Growth kaliti yoki o'zbekcha nomi); maktab fani / erkin matn — `null`.
String? builtinSubjectOf(String text) {
  final trimmed = text.trim();
  return _growthKeys[trimmed.toLowerCase()] ?? _keyByName[subjectNameKey(trimmed)];
}

/// Lug'at kaliti → jadval matni (`math` yoki «Algebra»).
String timetableTextOf(String key) {
  for (final MapEntry(key: growth, value: subject) in _growthKeys.entries) {
    if (subject == key) return growth;
  }
  return subjectLabel(key);
}

/// Ekrandagi nomi: «math» → «Matematika»; boshqa matn — o'zi.
String timetableSubjectLabel(String text) {
  final growth = _growthKeys[text.trim().toLowerCase()];
  return growth == null ? text.trim() : subjectLabel(growth);
}

/// Ikki jadval matni bitta fanmi («math» = «Matematika», «Oʻzbek tili» = «O'zbek tili»).
bool sameSubject(String a, String b) {
  final left = builtinSubjectOf(a);
  final right = builtinSubjectOf(b);
  if (left != null || right != null) return left == right;
  return subjectNameKey(a) == subjectNameKey(b);
}

/// O'qituvchi shu fanni o'tadimi: lug'at fani — yaqin fanlar bilan, maktab fani — nomi bo'yicha.
bool teachesSubject({required List<String> subjects, required List<String> customSubjects, required String text}) {
  final key = builtinSubjectOf(text);
  if (key != null) return subjects.any(relatedSubjectKeys(key).contains);
  final name = subjectNameKey(text);
  return name.isNotEmpty && customSubjects.any((custom) => subjectNameKey(custom) == name);
}

/// Lavozimda fan nomi bormi («Ona tili va adabiyot o'qituvchisi» → Ona tili).
bool positionMentions(String position, String text) {
  if (position.trim().isEmpty) return false;
  final haystack = subjectNameKey(position);
  final key = builtinSubjectOf(text);
  final name = subjectNameKey(key == null ? text : subjectLabel(key));
  return name.length >= 3 && haystack.contains(name);
}
