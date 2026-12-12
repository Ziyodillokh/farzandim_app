// Maktab fanlari lug'ati (TZ P15, `SchoolSubjectKey`): yagona tartib — dars yuklamasi ro'yxati va `/auth/me` sinflari
// bir xil saralanadi. Panel nomlari (o'zbek / rus) — panel tarjimalarida; bu yerdagi o'zbekcha nomlar faqat maktabning
// o'z fani (`SchoolCustomSubject`) lug'atdagi fanni takrorlamasligi uchun.

import { SchoolSubjectKey } from '@prisma/client';

/** Lug'at tartibi — enum e'lon qilingan tartib (o'quv rejasi bo'yicha). */
const SUBJECT_ORDER: ReadonlyMap<SchoolSubjectKey, number> = new Map(
  Object.values(SchoolSubjectKey).map((key, index) => [key, index]),
);

/** Fan tartibi: fan belgilanmagani (`null`) — birinchi. */
export function compareSubjects(a: SchoolSubjectKey | null, b: SchoolSubjectKey | null): number {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return (SUBJECT_ORDER.get(a) ?? 0) - (SUBJECT_ORDER.get(b) ?? 0);
}

/** Matnni solishtirish uchun: NFKC, kichik harf, tutuq belgilari bitta, ortiqcha bo'shliqsiz. */
export function normalizeText(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ʻʼ‘’`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lug'atdagi fanlarning panel o'zbekcha nomlari (`enums.schoolSubject` bilan aynan bir xil). */
export const SCHOOL_SUBJECT_NAMES_UZ: Readonly<Record<SchoolSubjectKey, string>> = {
  PRIMARY: "Boshlang'ich ta'lim",
  NATIVE: 'Ona tili',
  LITERATURE: 'Adabiyot',
  UZBEK: "O'zbek tili",
  RUSSIAN: 'Rus tili',
  ENGLISH: 'Ingliz tili',
  FOREIGN_OTHER: 'Boshqa chet tili',
  MATH: 'Matematika',
  ALGEBRA: 'Algebra',
  GEOMETRY: 'Geometriya',
  PHYSICS: 'Fizika',
  CHEMISTRY: 'Kimyo',
  BIOLOGY: 'Biologiya',
  GEOGRAPHY: 'Geografiya',
  HISTORY: 'Tarix',
  LAW: 'Huquq',
  EDUCATION: 'Tarbiya',
  INFORMATICS: 'Informatika',
  TECHNOLOGY: 'Texnologiya',
  MUSIC: 'Musiqa',
  ART: "Tasviriy san'at",
  DRAWING: 'Chizmachilik',
  PHYSICAL_EDUCATION: 'Jismoniy tarbiya',
  DEFENSE: 'Chaqiruvgacha tayyorgarlik',
  ECONOMICS: 'Iqtisodiyot',
  OTHER: 'Boshqa',
};

const BUILTIN_BY_NAME_KEY: ReadonlyMap<string, SchoolSubjectKey> = new Map(
  (Object.entries(SCHOOL_SUBJECT_NAMES_UZ) as Array<[SchoolSubjectKey, string]>).map(([key, name]) => [normalizeText(name), key]),
);

/** Maktab fani nomi: chetdagi bo'shliqlarsiz, ichki bo'shliqlar bitta. */
export function cleanSubjectName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Maktab fani takror kaliti (`SchoolCustomSubject.nameKey`): «Arab  Tili» va «arab tili» — bitta fan. */
export function subjectNameKey(name: string): string {
  return normalizeText(name);
}

/** Nom lug'atdagi fanga to'g'ri kelsa — uning kaliti (maktab fani sifatida qo'shilmaydi); aks holda `null`. */
export function builtinSubjectOf(name: string): SchoolSubjectKey | null {
  return BUILTIN_BY_NAME_KEY.get(subjectNameKey(name)) ?? null;
}
