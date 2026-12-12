// Fan tanlovi qiymati (dars yuklamasi va dars jadvali uchun umumiy): lug'atdagi fan, maktabning o'z fani yoki jadvaldagi
// ro'yxatda yo'q eski matn. Select qiymati — satr «token»; bu yerda token ↔ tanlov ↔ saqlanadigan maydonlar.

import type { CustomSubject, SubjectKey, TeachingAssignment } from '@/data/contracts';
import { SUBJECT_KEYS } from '@/data/contracts';
import { subjectNameKey, subjectOfTimetableText, timetableTextOf } from '@/lib/school-subjects';

export type SubjectChoice =
  | { kind: 'builtin'; key: SubjectKey }
  | { kind: 'custom'; id: string; name: string }
  /** Jadval katagidagi, lug'atda ham, maktab fanlarida ham yo'q matn (avval «Boshqa…» bilan yozilgan) — o'zgarishsiz saqlanadi. */
  | { kind: 'legacy'; text: string };

const CUSTOM_PREFIX = 'custom:';
const LEGACY_PREFIX = 'legacy:';
/** Ro'yxat oxiridagi «Yangi fan qo'shish» bandi (qiymat sifatida tanlanmaydi). */
export const ADD_SUBJECT_TOKEN = '__add_subject__';

export function choiceToken(choice: SubjectChoice | null): string {
  if (!choice) return '';
  if (choice.kind === 'builtin') return choice.key;
  return choice.kind === 'custom' ? `${CUSTOM_PREFIX}${choice.id}` : `${LEGACY_PREFIX}${choice.text}`;
}

/** Token → tanlov. Maktab fani nomi ro'yxatdan (yoki joriy qiymatdan — ro'yxat hali yuklanmagan bo'lsa) olinadi. */
export function choiceFromToken(token: string, customs: readonly CustomSubject[], current: SubjectChoice | null): SubjectChoice | null {
  if (!token || token === ADD_SUBJECT_TOKEN) return current;
  if (token.startsWith(CUSTOM_PREFIX)) {
    const id = token.slice(CUSTOM_PREFIX.length);
    const name = customs.find((s) => s.id === id)?.name ?? (current?.kind === 'custom' && current.id === id ? current.name : null);
    return name === null ? current : { kind: 'custom', id, name };
  }
  if (token.startsWith(LEGACY_PREFIX)) return { kind: 'legacy', text: token.slice(LEGACY_PREFIX.length) };
  return (SUBJECT_KEYS as readonly string[]).includes(token) ? { kind: 'builtin', key: token as SubjectKey } : current;
}

/** Dars yuklamasi qatori → tanlov (`null` — fan belgilanmagan). */
export function choiceOfAssignment(row: Pick<TeachingAssignment, 'subject' | 'customSubjectId' | 'subjectName'>): SubjectChoice | null {
  if (row.subject === null) return null;
  if (row.subject === 'OTHER' && row.customSubjectId) return { kind: 'custom', id: row.customSubjectId, name: row.subjectName ?? '' };
  return { kind: 'builtin', key: row.subject };
}

/** Tanlov → dars yuklamasi maydonlari: maktab fani — `OTHER` + `customSubjectId` (jadval matni yuklamada bo'lmaydi). */
export function teachingFieldsOf(choice: SubjectChoice): { subject: SubjectKey; customSubjectId: string | null } {
  if (choice.kind === 'custom') return { subject: 'OTHER', customSubjectId: choice.id };
  return { subject: choice.kind === 'builtin' ? choice.key : 'OTHER', customSubjectId: null };
}

/** Ikki tanlov bir xil fanmi (tahrirda «o'zgarmadi»ni aniqlash uchun). */
export function sameChoice(a: SubjectChoice | null, b: SubjectChoice | null): boolean {
  return choiceToken(a) === choiceToken(b);
}

/** Jadval katagi matni → tanlov: lug'at kaliti / nomi, so'ng maktab fani nomi; boshqasi — eski matn. */
export function choiceOfTimetableText(text: string, customs: readonly CustomSubject[]): SubjectChoice | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const builtin = subjectOfTimetableText(trimmed);
  if (builtin) return { kind: 'builtin', key: builtin };
  const key = subjectNameKey(trimmed);
  const custom = customs.find((s) => subjectNameKey(s.name) === key);
  return custom ? { kind: 'custom', id: custom.id, name: custom.name } : { kind: 'legacy', text: trimmed };
}

/** Tanlov → jadval katagi matni (`math` kabi kalit, lug'at fanining o'zbekcha nomi yoki maktab fani nomi). */
export function timetableTextOfChoice(choice: SubjectChoice | null): string {
  if (!choice) return '';
  if (choice.kind === 'builtin') return timetableTextOf(choice.key);
  return choice.kind === 'custom' ? choice.name : choice.text;
}
