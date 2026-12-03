import type { IsoDate, SubjectKey, TeachingAssignment } from '@/data/contracts';

/** Fan tanlovi guruhlari (`teaching.subjectGroups.*`): har bir fan — aynan bitta guruhda. */
export type SubjectGroupKey = 'primary' | 'languages' | 'exact' | 'natural' | 'social' | 'arts' | 'other';

export const SUBJECT_GROUPS: ReadonlyArray<{ key: SubjectGroupKey; subjects: readonly SubjectKey[] }> = [
  { key: 'primary', subjects: ['PRIMARY'] },
  { key: 'languages', subjects: ['NATIVE', 'LITERATURE', 'UZBEK', 'RUSSIAN', 'ENGLISH', 'FOREIGN_OTHER'] },
  { key: 'exact', subjects: ['MATH', 'ALGEBRA', 'GEOMETRY', 'PHYSICS', 'INFORMATICS'] },
  { key: 'natural', subjects: ['CHEMISTRY', 'BIOLOGY', 'GEOGRAPHY'] },
  { key: 'social', subjects: ['HISTORY', 'LAW', 'ECONOMICS', 'EDUCATION'] },
  { key: 'arts', subjects: ['TECHNOLOGY', 'MUSIC', 'ART', 'DRAWING', 'PHYSICAL_EDUCATION', 'DEFENSE'] },
  { key: 'other', subjects: ['OTHER'] },
];

/** Qator holati: bugun amal qiladi, keyin boshlanadi, tugagan (`endsOn` bugundan oldin) yoki boshlanmasdan bekor qilingan. */
export type TeachingRowState = 'active' | 'future' | 'ended' | 'cancelled';

export function teachingRowState(row: Pick<TeachingAssignment, 'active' | 'startsOn' | 'endsOn'>, today: IsoDate): TeachingRowState {
  if (row.active) return 'active';
  if (row.endsOn !== null && row.endsOn < row.startsOn) return 'cancelled';
  return row.endsOn !== null && row.endsOn < today ? 'ended' : 'future';
}

/** Tugagan yoki bekor qilingan qatorda amallar yo'q. */
export function isTeachingClosed(state: TeachingRowState): boolean {
  return state === 'ended' || state === 'cancelled';
}
