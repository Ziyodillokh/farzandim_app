// Dars jadvalidagi darsning o'qituvchisi (TZ P16). Huquq bermaydi — faqat «kimning darsi» (o'qituvchi ilovasidagi
// «Bugun», panel jadvali). Manba — sinfning FAOL dars yuklamalari:
// 1. `teaching.manage` egasi qo'lda bog'lagan (pin) — o'sha xodimning shu sinfda faol yuklamasi bo'lsa;
// 2. aks holda avtomatik, shu tartibda (har bosqichda faqat BITTA xodim topilsa):
//    a) jadvaldagi ism (to'liq yoki «Familiya I.», «Sh.», «Oʻ.» kabi bosh harflar) — eng aniq belgi;
//    a') maktabning o'z fani: jadvaldagi fan nomi yuklamadagi maktab fani nomiga teng («Arab tili»);
//    b) fanning aniq kaliti (`algebra` -> ALGEBRA, `math` -> MATH);
//    c) fanning keng to'plami (`math` -> MATH / ALGEBRA / GEOMETRY);
//    d) a)–c) HECH KIMNI topmasa (ikki ma'noli emas) — sinfning yagona boshlang'ich (PRIMARY) o'qituvchisi: 1–4-sinflarda
//       sinf o'qituvchisi deyarli hamma fanni o'tadi; ingliz tili kabi alohida fan o'qituvchisi c) gacha topiladi. Jadvaldagi
//       ism hech kimga mos kelmasa ham (tizimda yo'q o'qituvchi, xato yozilgan) — fan bosqichlari kabi to'siq emas;
// 3. bir ma'noli topilmasa — `null` (jadvalda «belgilanmagan», o'qituvchiga ma'lumot xatosi sifatida ko'rinadi).
// Avtomatik bog'lanish saqlanmaydi: yuklama o'zgarsa (o'qituvchi almashsa) jadval o'zi to'g'ri ko'rsatadi.

import { SchoolSubjectKey } from '@prisma/client';
import { normalizeText } from '../common/school-subjects';

export { normalizeText };

export interface TeachingCandidate {
  staffId: string;
  fullName: string;
  subject: SchoolSubjectKey | null;
  /** Maktabning o'z fani nomi (`subject = OTHER`); lug'atdagi fan — `null`. */
  customName: string | null;
}

export interface LessonTeacherSource {
  subject: string;
  teacherName: string | null;
  teacherStaffId: string | null;
  teacherPinned: boolean;
}

export type LessonTeacher = { staffId: string; source: 'PINNED' | 'AUTO' } | null;

const K = SchoolSubjectKey;

/** Dars jadvalidagi fan (`LearningSubject` kichik harfda yoki erkin nom) -> yuklama fanlari. */
const SUBJECT_ALIASES: ReadonlyMap<string, readonly SchoolSubjectKey[]> = new Map([
  ['math', [K.MATH, K.ALGEBRA, K.GEOMETRY]],
  ['matematika', [K.MATH, K.ALGEBRA, K.GEOMETRY]],
  ['algebra', [K.ALGEBRA, K.MATH]],
  ['geometriya', [K.GEOMETRY, K.MATH]],
  ['english', [K.ENGLISH]],
  ['ingliz tili', [K.ENGLISH]],
  ['native', [K.NATIVE, K.UZBEK]],
  ['ona tili', [K.NATIVE, K.UZBEK]],
  ["o'zbek tili", [K.UZBEK, K.NATIVE]],
  ['adabiyot', [K.LITERATURE]],
  ['history', [K.HISTORY]],
  ['tarix', [K.HISTORY]],
  ['biology', [K.BIOLOGY]],
  ['biologiya', [K.BIOLOGY]],
  ['geography', [K.GEOGRAPHY]],
  ['geografiya', [K.GEOGRAPHY]],
  ['physics', [K.PHYSICS]],
  ['fizika', [K.PHYSICS]],
  ['chemistry', [K.CHEMISTRY]],
  ['kimyo', [K.CHEMISTRY]],
  ['informatics', [K.INFORMATICS]],
  ['informatika', [K.INFORMATICS]],
  ['russian', [K.RUSSIAN]],
  ['rus tili', [K.RUSSIAN]],
  ['huquq', [K.LAW]],
  ['tarbiya', [K.EDUCATION]],
  ['texnologiya', [K.TECHNOLOGY]],
  ['musiqa', [K.MUSIC]],
  ["tasviriy san'at", [K.ART]],
  ['chizmachilik', [K.DRAWING]],
  ['jismoniy tarbiya', [K.PHYSICAL_EDUCATION]],
  ['chqbt', [K.DEFENSE]],
  ['iqtisod', [K.ECONOMICS]],
]);

const SCHOOL_KEYS: ReadonlySet<string> = new Set(Object.values(SchoolSubjectKey));


/** Fan kalitlari: birinchisi — aniq kalit, qolganlari — keng to'plam (bo'sh — erkin nom, mos kalit yo'q). */
export function subjectKeysOf(subject: string): readonly SchoolSubjectKey[] {
  const aliased = SUBJECT_ALIASES.get(normalizeText(subject));
  if (aliased) return aliased;
  const upper = subject.trim().toUpperCase();
  return SCHOOL_KEYS.has(upper) ? [upper as SchoolSubjectKey] : [];
}

/** O'zbek lotin alifbosidagi ikki belgili harflar — bosh harf sifatida ham yoziladi («Sh.», «Oʻ.»). */
const DIGRAPH_INITIALS: ReadonlySet<string> = new Set(['sh', 'ch', "o'", "g'", 'ng']);

const isInitialOf = (initial: string, word: string) =>
  (initial.length === 1 || DIGRAPH_INITIALS.has(initial)) && word.startsWith(initial);

/** Jadvaldagi ism xodimga mosmi: to'liq (tartibi bilan) yoki «Familiya I.» / «Familiya I. O.». */
export function nameMatches(teacherName: string, fullName: string): boolean {
  const given = normalizeText(teacherName).replace(/\./g, ' ').split(' ').filter(Boolean);
  const actual = normalizeText(fullName).split(' ').filter(Boolean);
  if (given.length === 0 || actual.length === 0) return false;
  if (given.join(' ') === actual.join(' ')) return true;
  const [surname, ...initials] = given;
  if (surname !== actual[0] || initials.length === 0 || initials.length > actual.length - 1) return false;
  return initials.every((initial, i) => isInitialOf(initial, actual[i + 1]));
}

const single = (list: readonly TeachingCandidate[]): string | null => {
  const ids = new Set(list.map((c) => c.staffId));
  return ids.size === 1 ? [...ids][0] : null;
};

export function resolveLessonTeacher(lesson: LessonTeacherSource, candidates: readonly TeachingCandidate[]): LessonTeacher {
  if (lesson.teacherPinned) {
    if (lesson.teacherStaffId === null) return null;
    // Qo'lda bog'langan xodimning yuklamasi tugagan bo'lsa — bog'lanish e'tiborsiz, avtomatik tanlov.
    if (candidates.some((c) => c.staffId === lesson.teacherStaffId)) return { staffId: lesson.teacherStaffId, source: 'PINNED' };
  }
  const keys = subjectKeysOf(lesson.subject);
  const name = lesson.teacherName;
  const lessonSubject = normalizeText(lesson.subject);
  const byName = name ? candidates.filter((c) => nameMatches(name, c.fullName)) : [];
  const custom = candidates.filter((c) => c.customName !== null && normalizeText(c.customName) === lessonSubject);
  const exact = keys.length > 0 ? candidates.filter((c) => c.subject === keys[0]) : [];
  const broad = candidates.filter((c) => c.subject !== null && keys.includes(c.subject));
  const nobodyFound = byName.length === 0 && custom.length === 0 && exact.length === 0 && broad.length === 0;
  const primary = nobodyFound ? candidates.filter((c) => c.subject === K.PRIMARY) : [];
  const auto = single(byName) ?? single(custom) ?? single(exact) ?? single(broad) ?? single(primary);
  return auto ? { staffId: auto, source: 'AUTO' } : null;
}
