// Fanlar lug'ati yordamchilari (TZ P15): maktab fani nomini solishtirish, lug'atdagi fanni nomidan topish va dars jadvali
// katagidagi matn bilan almashinuv. Jadval fanni matn sifatida saqlaydi: Growth Learning kaliti (`math`) bor fanlar — kalit,
// qolganlari — o'zbekcha nomi, maktab fanlari — o'z nomi (ilovalar ham shu matnni ko'rsatadi).

import { SUBJECT_KEYS, type SubjectKey } from '@/data/contracts';
import { TIMETABLE_SUBJECT_KEYS, type TimetableSubjectKey } from '@/data/schemas/timetable';
import { enums as ruEnums } from '@/i18n/ru/enums';
import { enums as uzEnums } from '@/i18n/uz/enums';

/** Nomni solishtirish kaliti (backend `normalizeText`): NFKC, kichik harf, tutuq belgilari bitta, bo'shliqlar yig'ilgan. */
export function subjectNameKey(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ʻʼ‘’`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lug'at fanining o'zbekcha nomi — jadvalga shu matn yoziladi. */
export function uzSubjectName(key: SubjectKey): string {
  return uzEnums.schoolSubject[key];
}

export function ruSubjectName(key: SubjectKey): string {
  return ruEnums.schoolSubject[key];
}

/** Bir-birini qoplaydigan fanlar (backend `subjectKeysOf`): «Matematika» darsini «Algebra» o'qituvchisi ham o'tishi mumkin. */
const RELATED_SUBJECTS: Readonly<Partial<Record<SubjectKey, readonly SubjectKey[]>>> = {
  MATH: ['MATH', 'ALGEBRA', 'GEOMETRY'],
  ALGEBRA: ['ALGEBRA', 'MATH'],
  GEOMETRY: ['GEOMETRY', 'MATH'],
  NATIVE: ['NATIVE', 'UZBEK'],
  UZBEK: ['UZBEK', 'NATIVE'],
};

/** Fanning o'zi va unga yaqin fanlar (birinchisi — o'zi). */
export function relatedSubjectKeys(key: SubjectKey): readonly SubjectKey[] {
  return RELATED_SUBJECTS[key] ?? [key];
}

const KEY_BY_NAME: ReadonlyMap<string, SubjectKey> = new Map(
  SUBJECT_KEYS.flatMap((key) => [
    [subjectNameKey(uzEnums.schoolSubject[key]), key] as const,
    [subjectNameKey(ruEnums.schoolSubject[key]), key] as const,
  ]),
);

/** Nomi (o'zbekcha yoki ruscha) lug'atdagi fanga to'g'ri keladimi: «matematika» → MATH; aks holda `null`. */
export function builtinSubjectOf(name: string): SubjectKey | null {
  return KEY_BY_NAME.get(subjectNameKey(name)) ?? null;
}

/** Growth Learning kaliti bor fanlar (jadvalda kalit sifatida saqlanadi, ilovalar tarjima qiladi). */
const TIMETABLE_KEY_OF: Readonly<Partial<Record<SubjectKey, TimetableSubjectKey>>> = {
  MATH: 'math',
  NATIVE: 'native',
  ENGLISH: 'english',
  RUSSIAN: 'russian',
  HISTORY: 'history',
  BIOLOGY: 'biology',
  CHEMISTRY: 'chemistry',
  PHYSICS: 'physics',
  GEOGRAPHY: 'geography',
  INFORMATICS: 'informatics',
};

const SUBJECT_OF_TIMETABLE_KEY: ReadonlyMap<string, SubjectKey> = new Map(
  Object.entries(TIMETABLE_KEY_OF).map(([key, timetableKey]) => [timetableKey, key as SubjectKey]),
);

/** Lug'at fani → jadval katagi matni: `math` kabi kalit yoki o'zbekcha nomi («Algebra»). */
export function timetableTextOf(key: SubjectKey): string {
  return TIMETABLE_KEY_OF[key] ?? uzSubjectName(key);
}

/** Jadval katagi matni → lug'at fani (kalit — `math`, yoki o'zbekcha / ruscha nomi); topilmasa `null`. */
export function subjectOfTimetableText(text: string): SubjectKey | null {
  const trimmed = text.trim();
  if ((TIMETABLE_SUBJECT_KEYS as readonly string[]).includes(trimmed)) return SUBJECT_OF_TIMETABLE_KEY.get(trimmed) ?? null;
  return builtinSubjectOf(trimmed);
}
