// Maktab fanlari lug'ati (TZ P15, `SchoolSubjectKey`): yagona tartib — dars yuklamasi ro'yxati va `/auth/me` sinflari
// bir xil saralanadi. Nomlar (o'zbek / rus) — panel tarjimalarida.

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
