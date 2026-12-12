// Dars jadvalidan dars yuklamasi (backend `timetable/timetable-teaching-sync.ts` bilan bir xil, sof funksiyalar). `teaching.manage`
// egasi jadvalni saqlaganda: katakda tanlangan (aniq) o'qituvchining shu sinfda shu fan bo'yicha ochiq yuklamasi bo'lmasa — qo'shiladi;
// jadval fanni TO'LIQ belgilagan bo'lsa (shu fanning har darsida aniq o'qituvchi) va xodim ularning hech birida bo'lmasa — yuklamasi
// tugaydi. Guruhli, kelgusidagi, boshlang'ich sinf (PRIMARY) va fani belgilanmagan yuklamalar hech qachon tugatilmaydi.

import type { IsoDate, SubjectKey } from '@/data/contracts';
import { builtinSubjectOf, subjectNameKey } from '@/lib/school-subjects';
import { subjectKeysOf } from './lesson-teacher';
import type { MockCustomSubject, MockTeachingAssignment } from './tables';
import { isTeachingActive } from './teaching';

/** Darsning fani yuklama tilida: aniq fan (+ maktab fani) va shu darsni «qoplaydigan» yuklama fanlari. */
export type SubjectTarget = { subject: SubjectKey; customSubjectId: string | null; coverKeys: readonly SubjectKey[] };

/**
 * Jadval matni → yuklama fani; lug'atda ham, maktab fanlarida ham yo'q — yangi maktab fani kerak (`newCustomName`);
 * umumiy «Boshqa» — `null` (yuklamaga aylanmaydi).
 */
export function lessonSubjectTarget(subject: string, customs: readonly Pick<MockCustomSubject, 'id' | 'nameKey'>[]): SubjectTarget | { newCustomName: string } | null {
  const keys = subjectKeysOf(subject);
  const builtin = keys[0] ?? builtinSubjectOf(subject);
  if (builtin === 'OTHER') return null;
  if (builtin) return { subject: builtin, customSubjectId: null, coverKeys: keys.length > 0 ? keys : [builtin] };
  const nameKey = subjectNameKey(subject);
  const custom = customs.find((c) => c.nameKey === nameKey);
  return custom ? { subject: 'OTHER', customSubjectId: custom.id, coverKeys: [] } : { newCustomName: subject.trim().replace(/\s+/g, ' ') };
}

type Row = Pick<MockTeachingAssignment, 'id' | 'staffId' | 'subject' | 'customSubjectId' | 'groupName' | 'startsOn' | 'endsOn'>;

/** `teacherStaffId` — faqat aniq tanlangan o'qituvchi (`null` — tanlanmagan, avtomatik). */
export type SyncLesson = { teacherStaffId: string | null; target: SubjectTarget };

export type TeachingSyncPlan = { create: { staffId: string; subject: SubjectKey; customSubjectId: string | null }[]; end: string[] };

const customOf = (row: Pick<Row, 'customSubjectId'>) => row.customSubjectId ?? null;

/** Yuklama shu dars fanini qoplaydimi (boshlang'ich sinf o'qituvchisi — hammasini). */
function covers(row: Row, target: SubjectTarget): boolean {
  if (row.subject === 'PRIMARY') return true;
  if (target.customSubjectId) return customOf(row) === target.customSubjectId;
  return row.subject !== null && target.coverKeys.includes(row.subject);
}

/** Dars shu yuklama faniga tegishlimi (tugatish uchun: jadval shu fanni belgilaydimi). */
function concerns(target: SubjectTarget, row: Row): boolean {
  const custom = customOf(row);
  if (custom) return target.customSubjectId === custom;
  return row.subject !== null && target.coverKeys.includes(row.subject);
}

/** Tugatilishi mumkin: bugun amal qiladi, guruhsiz, fani aniq (PRIMARY va maktab fanisiz «Boshqa» — emas). */
function endable(row: Row, today: IsoDate): boolean {
  if (!isTeachingActive(row, today) || row.groupName !== null || row.subject === null || row.subject === 'PRIMARY') return false;
  return row.subject !== 'OTHER' || customOf(row) !== null;
}

/** `open` — shu sinfning ochiq (bugungi va kelgusidagi, bekor qilinmagan) yuklamalari. */
export function planTeachingSync(input: { lessons: readonly SyncLesson[]; open: readonly Row[]; today: IsoDate }): TeachingSyncPlan {
  const create: TeachingSyncPlan['create'] = [];
  const seen = new Set<string>();
  for (const lesson of input.lessons) {
    const staffId = lesson.teacherStaffId;
    if (!staffId) continue;
    const key = `${staffId}|${lesson.target.subject}|${lesson.target.customSubjectId ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (input.open.some((row) => row.staffId === staffId && covers(row, lesson.target))) continue;
    create.push({ staffId, subject: lesson.target.subject, customSubjectId: lesson.target.customSubjectId });
  }
  const end = input.open
    .filter((row) => endable(row, input.today))
    .filter((row) => {
      const relevant = input.lessons.filter((l) => concerns(l.target, row));
      if (relevant.length === 0 || relevant.some((l) => !l.teacherStaffId)) return false;
      return !relevant.some((l) => l.teacherStaffId === row.staffId);
    })
    .map((row) => row.id);
  return { create, end };
}
