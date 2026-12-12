// Jadval katagidagi «O'qituvchi» tanlovi: fan tanlangach, shu fanni o'qitadiganlar ro'yxat boshida turadi va — sinfda shu fan
// o'qituvchisi bitta bo'lsa — o'zi tanlanadi. Manbalar: sinfning faol dars yuklamalari (`ClassTimetable.teachers`), shu haftaning
// qoralamasidagi boshqa kataklar (tanlangan o'qituvchi yoki yozilgan ism), maktab bo'yicha faol yuklamalar va xodimning lavozimi.
// `teaching.manage` egasi maktabning istalgan o'qituvchisini tanlay oladi (saqlanganda yuklama o'zi tuziladi); sinf rahbari —
// faqat shu sinfda dars beradiganlarni (jadval huquq bermaydi).

import type { CustomSubject, TeachingAssignment, TimetableTeacherOption } from '@/data/contracts';
import { nameMatches } from '@/data/mock/lesson-teacher';
import { choiceOfTimetableText, type SubjectChoice } from '@/features/teaching/subject-choice';
import { relatedSubjectKeys, ruSubjectName, subjectNameKey, uzSubjectName } from '@/lib/school-subjects';
import type { Grid } from './grid';

export type TeacherStaff = { id: string; fullName: string; position?: string };

export type TeacherChoiceOption = {
  staffId: string;
  fullName: string;
  /** Shu fanni o'qitadigan sinflari (maktab yuklamasidan). */
  classNames: string[];
  /** Lavozim (sinflar noma'lum bo'lsa ko'rsatiladi). */
  position: string;
};

export type TeacherChoices = {
  /** Shu fanni o'qitadiganlar (sinfdagilar birinchi). */
  suggested: TeacherChoiceOption[];
  /** Qolgan o'qituvchilar. */
  others: TeacherChoiceOption[];
  /** O'zi tanlanadigan o'qituvchi: sinfda (yoki qoralamada) shu fanni bitta odam o'tsa. */
  preselect: string | null;
};

export type TeacherChoiceInput = {
  subject: SubjectChoice | null;
  /** Sinfning faol yuklamasi bor o'qituvchilari. */
  classTeachers: readonly TimetableTeacherOption[];
  /** Maktabning faol o'qituvchilari (`teaching.manage`); `undefined` — faqat sinf o'qituvchilari tanlanadi. */
  staff?: readonly TeacherStaff[];
  /** Maktab bo'yicha ochiq yuklamalar (`teaching.manage`). */
  assignments?: readonly TeachingAssignment[];
  /** Shu sinf haftasining qoralamasi va tahrirlanayotgan katak (u hisobga olinmaydi). */
  draft: Readonly<Grid>;
  editingKey: string;
  customs: readonly CustomSubject[];
};

const sameChoice = (a: SubjectChoice, b: SubjectChoice | null): boolean => {
  if (!b || a.kind !== b.kind) return false;
  if (a.kind === 'builtin' && b.kind === 'builtin') return a.key === b.key;
  if (a.kind === 'custom' && b.kind === 'custom') return a.id === b.id;
  return a.kind === 'legacy' && b.kind === 'legacy' && subjectNameKey(a.text) === subjectNameKey(b.text);
};

const textOf = (choice: Exclude<SubjectChoice, { kind: 'builtin' }>) => (choice.kind === 'custom' ? choice.name : choice.text);

/** Yuklama fani shu tanlovga mosmi (lug'at fani — yaqin fanlar bilan: «Matematika» ↔ «Algebra»; maktab fani — id yoki nomi). */
function coversAssignment(choice: SubjectChoice, row: Pick<TeachingAssignment, 'subject' | 'customSubjectId' | 'subjectName'>): boolean {
  if (choice.kind === 'builtin') return row.subject !== null && relatedSubjectKeys(choice.key).includes(row.subject);
  if (choice.kind === 'custom' && row.customSubjectId === choice.id) return true;
  return row.subjectName !== null && subjectNameKey(row.subjectName) === subjectNameKey(textOf(choice));
}

/** Sinf o'qituvchisi shu fanni o'tadimi (`subjects` — lug'at kalitlari, `customSubjects` — maktab fanlari nomlari). */
function classTeacherCovers(choice: SubjectChoice, teacher: TimetableTeacherOption): boolean {
  if (choice.kind === 'builtin') return teacher.subjects.some((s) => relatedSubjectKeys(choice.key).includes(s));
  const name = subjectNameKey(textOf(choice));
  return (teacher.customSubjects ?? []).some((n) => subjectNameKey(n) === name);
}

/** Lavozimda fan nomi bormi («Ona tili va adabiyot oʻqituvchisi» → Ona tili, Adabiyot). */
function positionCovers(choice: SubjectChoice, position: string | undefined): boolean {
  if (!position) return false;
  const text = subjectNameKey(position);
  const names = choice.kind === 'builtin' ? [uzSubjectName(choice.key), ruSubjectName(choice.key)] : [textOf(choice)];
  return names.some((n) => {
    const key = subjectNameKey(n);
    return key.length >= 3 && text.includes(key);
  });
}

const byName = (a: TeacherChoiceOption, b: TeacherChoiceOption) => a.fullName.localeCompare(b.fullName, 'uz') || a.staffId.localeCompare(b.staffId);

/** Qoralamadagi boshqa kataklarda shu fanga tanlangan o'qituvchilar (foydalanuvchining eng yangi qarori). */
function draftTeachersOf(input: TeacherChoiceInput, choice: SubjectChoice): Set<string> {
  const ids = new Set<string>();
  for (const [key, cell] of Object.entries(input.draft)) {
    if (key === input.editingKey || !cell.teacherStaffId) continue;
    if (sameChoice(choice, choiceOfTimetableText(cell.subject, input.customs))) ids.add(cell.teacherStaffId);
  }
  return ids;
}

/** Sinfda shu fanni o'tadiganlar (faol yuklama bo'yicha). */
function classTeachersOf(input: TeacherChoiceInput, choice: SubjectChoice): Set<string> {
  return new Set(input.classTeachers.filter((t) => classTeacherCovers(choice, t)).map((t) => t.staffId));
}

/** Shu fan kataklarida yozilgan ism («Xudoyberdiyev S.M.» — import qilingan jadval) bo'yicha mos xodimlar. */
function namedTeachersOf(input: TeacherChoiceInput, choice: SubjectChoice, pool: readonly TeacherStaff[]): Set<string> {
  const names = new Set<string>();
  for (const cell of Object.values(input.draft)) {
    if (cell.teacherName && sameChoice(choice, choiceOfTimetableText(cell.subject, input.customs))) names.add(cell.teacherName);
  }
  return new Set(pool.filter((s) => [...names].some((n) => nameMatches(n, s.fullName))).map((s) => s.id));
}

/** Boshlang'ich sinf o'qituvchisi (u deyarli hamma fanni o'tadi). */
const primaryTeachersOf = (input: TeacherChoiceInput) => new Set(input.classTeachers.filter((t) => t.subjects.includes('PRIMARY')).map((t) => t.staffId));

/**
 * «Yaqin» o'qituvchilar — birinchi bo'sh bo'lmagani: qoralamada shu fanga tanlanganlar (eng yangi qaror) → sinfdagi shu fan
 * yuklamasi → kataklardagi ism → boshlang'ich sinf o'qituvchisi.
 */
function nearTeachersOf(input: TeacherChoiceInput, choice: SubjectChoice, pool: readonly TeacherStaff[]): Set<string> {
  const steps = [
    () => draftTeachersOf(input, choice),
    () => classTeachersOf(input, choice),
    () => namedTeachersOf(input, choice, pool),
    () => primaryTeachersOf(input),
  ];
  for (const step of steps) {
    const ids = step();
    if (ids.size > 0) return ids;
  }
  return new Set();
}

export function teacherChoices(input: TeacherChoiceInput): TeacherChoices {
  const pool: readonly TeacherStaff[] = input.staff ?? input.classTeachers.map((t) => ({ id: t.staffId, fullName: t.fullName }));
  const choice = input.subject;
  const classNamesOf = (staffId: string): string[] => {
    if (!choice || !input.assignments) return [];
    const names = input.assignments.filter((a) => a.staffId === staffId && coversAssignment(choice, a)).map((a) => a.className);
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'uz', { numeric: true }));
  };
  const rows = pool.map((s) => ({
    staff: s,
    option: { staffId: s.id, fullName: s.fullName, classNames: classNamesOf(s.id), position: s.position ?? '' } satisfies TeacherChoiceOption,
  }));
  if (!choice) return { suggested: [], others: rows.map((r) => r.option).sort(byName), preselect: null };

  const near = nearTeachersOf(input, choice, pool);
  const nearInPool = rows.filter((r) => near.has(r.staff.id));
  const preselect = nearInPool.length === 1 ? (nearInPool[0]?.staff.id ?? null) : null;

  const inClass = classTeachersOf(input, choice);
  const isSuggested = (r: (typeof rows)[number]) => inClass.has(r.staff.id) || r.option.classNames.length > 0 || positionCovers(choice, r.staff.position);
  // «Yaqin»lar birinchi, keyin qolgan taklif qilinganlar — har guruh ism bo'yicha.
  const suggested = [
    ...nearInPool.map((r) => r.option).sort(byName),
    ...rows.filter((r) => !near.has(r.staff.id) && isSuggested(r)).map((r) => r.option).sort(byName),
  ];
  const suggestedIds = new Set(suggested.map((o) => o.staffId));
  const others = rows.filter((r) => !suggestedIds.has(r.staff.id)).map((r) => r.option).sort(byName);
  return { suggested, others, preselect };
}
