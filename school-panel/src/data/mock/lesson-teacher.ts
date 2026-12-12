import { SUBJECT_KEYS, type SubjectKey } from '@/data/contracts';

/**
 * Dars jadvalidagi darsning o'qituvchisi (TZ P16) — backend `timetable/lesson-teacher.ts` qoidasi (mock uchun nusxa):
 * 1. qo'lda bog'langan (pin) — o'sha xodimning sinfda faol yuklamasi bo'lsa; «hech kim» ham bog'lanadi;
 * 2. aks holda avtomatik, har bosqichda faqat BITTA xodim topilsa: jadvaldagi ism → maktab fani nomi → fanning aniq kaliti →
 *    keng to'plam;
 *    oldingi bosqichlar HECH KIMNI topmasa (ikki ma'noli emas) — sinfning yagona boshlang'ich (PRIMARY) o'qituvchisi;
 * 3. bir ma'noli topilmasa — `null`.
 */
/** `customName` — maktab fani nomi (`subject = OTHER`); lug'atdagi fan — `null` (eski chaqiruvlar — yo'q). */
export type TeachingCandidate = { staffId: string; fullName: string; subject: SubjectKey | null; customName?: string | null };
export type LessonTeacherSource = { subject: string; teacherName: string | null; teacherStaffId: string | null; teacherPinned: boolean };
export type LessonTeacher = { staffId: string; source: 'PINNED' | 'AUTO' } | null;

const SUBJECT_ALIASES: ReadonlyMap<string, readonly SubjectKey[]> = new Map<string, readonly SubjectKey[]>([
  ['math', ['MATH', 'ALGEBRA', 'GEOMETRY']],
  ['matematika', ['MATH', 'ALGEBRA', 'GEOMETRY']],
  ['algebra', ['ALGEBRA', 'MATH']],
  ['geometriya', ['GEOMETRY', 'MATH']],
  ['english', ['ENGLISH']],
  ['ingliz tili', ['ENGLISH']],
  ['native', ['NATIVE', 'UZBEK']],
  ['ona tili', ['NATIVE', 'UZBEK']],
  ["o'zbek tili", ['UZBEK', 'NATIVE']],
  ['adabiyot', ['LITERATURE']],
  ['history', ['HISTORY']],
  ['tarix', ['HISTORY']],
  ['biology', ['BIOLOGY']],
  ['biologiya', ['BIOLOGY']],
  ['geography', ['GEOGRAPHY']],
  ['geografiya', ['GEOGRAPHY']],
  ['physics', ['PHYSICS']],
  ['fizika', ['PHYSICS']],
  ['chemistry', ['CHEMISTRY']],
  ['kimyo', ['CHEMISTRY']],
  ['informatics', ['INFORMATICS']],
  ['informatika', ['INFORMATICS']],
  ['russian', ['RUSSIAN']],
  ['rus tili', ['RUSSIAN']],
  ['huquq', ['LAW']],
  ['tarbiya', ['EDUCATION']],
  ['texnologiya', ['TECHNOLOGY']],
  ['musiqa', ['MUSIC']],
  ["tasviriy san'at", ['ART']],
  ['chizmachilik', ['DRAWING']],
  ['jismoniy tarbiya', ['PHYSICAL_EDUCATION']],
  ['chqbt', ['DEFENSE']],
  ['iqtisod', ['ECONOMICS']],
]);

const SCHOOL_KEYS: ReadonlySet<string> = new Set(SUBJECT_KEYS);

/** Solishtirish uchun: kichik harf, tutuq belgilari bitta, ortiqcha bo'shliqsiz. */
export function normalizeText(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ʻʼ‘’`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Fan kalitlari: birinchisi — aniq kalit, qolganlari — keng to'plam (bo'sh — erkin nom). */
export function subjectKeysOf(subject: string): readonly SubjectKey[] {
  const aliased = SUBJECT_ALIASES.get(normalizeText(subject));
  if (aliased) return aliased;
  const upper = subject.trim().toUpperCase();
  return SCHOOL_KEYS.has(upper) ? [upper as SubjectKey] : [];
}

const DIGRAPH_INITIALS: ReadonlySet<string> = new Set(['sh', 'ch', "o'", "g'", 'ng']);

const isInitialOf = (initial: string, word: string | undefined) =>
  word !== undefined && (initial.length === 1 || DIGRAPH_INITIALS.has(initial)) && word.startsWith(initial);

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
  const ids = [...new Set(list.map((c) => c.staffId))];
  return ids.length === 1 ? (ids[0] ?? null) : null;
};

export function resolveLessonTeacher(lesson: LessonTeacherSource, candidates: readonly TeachingCandidate[]): LessonTeacher {
  if (lesson.teacherPinned) {
    if (lesson.teacherStaffId === null) return null;
    if (candidates.some((c) => c.staffId === lesson.teacherStaffId)) return { staffId: lesson.teacherStaffId, source: 'PINNED' };
  }
  const keys = subjectKeysOf(lesson.subject);
  const name = lesson.teacherName;
  const byName = name ? candidates.filter((c) => nameMatches(name, c.fullName)) : [];
  const lessonName = normalizeText(lesson.subject);
  const custom = lessonName ? candidates.filter((c) => c.customName && normalizeText(c.customName) === lessonName) : [];
  const exact = keys.length > 0 ? candidates.filter((c) => c.subject === keys[0]) : [];
  const broad = candidates.filter((c) => c.subject !== null && keys.includes(c.subject));
  const nobodyFound = byName.length === 0 && custom.length === 0 && exact.length === 0 && broad.length === 0;
  const primary = nobodyFound ? candidates.filter((c) => c.subject === 'PRIMARY') : [];
  const auto = single(byName) ?? single(custom) ?? single(exact) ?? single(broad) ?? single(primary);
  return auto ? { staffId: auto, source: 'AUTO' } : null;
}
