// Dars jadvalidan dars yuklamasi (TZ P14/P16): jadval katagida o'qituvchi aniq tanlansa, shu sinfning yuklamasi jadvalga
// moslanadi. Sof qoidalar (bazasiz) — xizmat (`timetable.service.ts`) faqat `teaching.manage` egasi saqlaganda qo'llaydi.
//
// - Qo'shish: aniq tanlangan o'qituvchining shu fanni qamraydigan ochiq (faol yoki kelgusi) yuklamasi bo'lmasa — yangi
//   yuklama (butun sinf, bugundan). Boshlang'ich ta'lim (PRIMARY) yuklamasi sinfning hamma fanini qamraydi.
// - Tugatish: faqat jadval fanni TO'LIQ belgilagan bo'lsa — shu fanning har bir darsida o'qituvchi aniq tanlangan va bu
//   xodim ulardan birortasida ham yo'q. Guruhli, kelgusi, PRIMARY, fansiz va umumiy «Boshqa» yuklamalariga tegilmaydi.

import { SchoolSubjectKey } from '@prisma/client';
import { builtinSubjectOf, cleanSubjectName, subjectNameKey } from '../common/school-subjects';
import { isCancelled, isTeachingActive, isTeachingOpen } from '../teaching/teaching-rules';
import { subjectKeysOf } from './lesson-teacher';

const K = SchoolSubjectKey;

/** Darsning yuklamadagi fani: `subject` — yaratiladigan yuklama fani, `coverKeys` — shu darsni qamraydigan lug'at fanlari. */
export interface SubjectTarget {
  subject: SchoolSubjectKey;
  customSubjectId: string | null;
  coverKeys: readonly SchoolSubjectKey[];
}

export type LessonSubjectTarget =
  | { kind: 'target'; target: SubjectTarget }
  /** Maktabda hali yo'q fan nomi — avval maktab fani sifatida qo'shiladi. */
  | { kind: 'newCustom'; name: string; nameKey: string }
  /** Yuklamaga aylantirib bo'lmaydi (umumiy «Boshqa»). */
  | { kind: 'none' };

/** Jadvaldagi fan matni → yuklama fani: lug'at kaliti / taxallusi, o'zbekcha nomi, maktab fani yoki yangi maktab fani. */
export function lessonSubjectTarget(subject: string, customs: readonly { id: string; nameKey: string }[]): LessonSubjectTarget {
  const keys = subjectKeysOf(subject);
  const builtin = keys[0] ?? builtinSubjectOf(subject);
  if (builtin === K.OTHER) return { kind: 'none' };
  if (builtin) return { kind: 'target', target: { subject: builtin, customSubjectId: null, coverKeys: keys.length > 0 ? keys : [builtin] } };
  const nameKey = subjectNameKey(subject);
  const custom = customs.find((c) => c.nameKey === nameKey);
  if (custom) return { kind: 'target', target: { subject: K.OTHER, customSubjectId: custom.id, coverKeys: [] } };
  return { kind: 'newCustom', name: cleanSubjectName(subject), nameKey };
}

export interface SyncLesson {
  /** Shu so'rovda aniq tanlangan o'qituvchi; `null` — tanlanmagan (avtomatik yoki eski bog'lanish). */
  teacherStaffId: string | null;
  /** `null` — yuklamaga aylanmaydigan fan. */
  target: SubjectTarget | null;
}

export interface SyncRow {
  id: string;
  staffId: string;
  subject: SchoolSubjectKey | null;
  customSubjectId: string | null;
  groupName: string | null;
  startsOn: string;
  endsOn: string | null;
}

export interface PlannedTeaching {
  staffId: string;
  subject: SchoolSubjectKey;
  customSubjectId: string | null;
}

export interface TeachingSyncPlan {
  create: PlannedTeaching[];
  end: string[];
}

/** Yuklama qatori darsni qamraydimi (qo'shish uchun): PRIMARY — hammasini; maktab fani — o'zini; lug'at fani — keng to'plam. */
export function coversTarget(row: Pick<SyncRow, 'subject' | 'customSubjectId'>, target: SubjectTarget): boolean {
  if (row.subject === K.PRIMARY) return true;
  if (target.customSubjectId) return row.customSubjectId === target.customSubjectId;
  return row.subject !== null && target.coverKeys.includes(row.subject);
}

/** Dars shu (fanli) yuklama qatoriga tegishlimi (tugatish uchun): maktab fani — aynan o'zi; lug'at fani — keng to'plamda. */
function lessonBelongsTo(row: SyncRow, target: SubjectTarget): boolean {
  if (row.customSubjectId) return target.customSubjectId === row.customSubjectId;
  return target.customSubjectId === null && row.subject !== null && target.coverKeys.includes(row.subject);
}

/** Tugatilishi mumkin bo'lgan qator: bugun faol, butun sinf, aniq fanli (PRIMARY, fansiz va umumiy «Boshqa» emas). */
function endable(row: SyncRow, today: string): boolean {
  if (!isTeachingActive(row, today) || isCancelled(row)) return false;
  if (row.groupName !== null && row.groupName.trim() !== '') return false;
  if (row.subject === null || row.subject === K.PRIMARY) return false;
  return !(row.subject === K.OTHER && row.customSubjectId === null);
}

export function planTeachingSync(input: { lessons: readonly SyncLesson[]; open: readonly SyncRow[]; today: string }): TeachingSyncPlan {
  const open = input.open.filter((row) => isTeachingOpen(row, input.today));
  const create = new Map<string, PlannedTeaching>();
  for (const lesson of input.lessons) {
    const { teacherStaffId: staffId, target } = lesson;
    if (!staffId || !target) continue;
    if (open.some((row) => row.staffId === staffId && coversTarget(row, target))) continue;
    const key = `${staffId}|${target.subject}|${target.customSubjectId ?? ''}`;
    if (!create.has(key)) create.set(key, { staffId, subject: target.subject, customSubjectId: target.customSubjectId });
  }

  const end = open
    .filter((row) => endable(row, input.today))
    .filter((row) => {
      const relevant = input.lessons.filter((l): l is SyncLesson & { target: SubjectTarget } => l.target !== null && lessonBelongsTo(row, l.target));
      if (relevant.length === 0) return false;
      if (relevant.some((l) => l.teacherStaffId === null)) return false;
      return !relevant.some((l) => l.teacherStaffId === row.staffId);
    })
    .map((row) => row.id);

  return { create: [...create.values()], end };
}
