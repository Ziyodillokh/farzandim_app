// «Mening sinflarim va fanlarim» (TZ U20): o'qituvchi ilovasidagi uy ishi formasi shu ro'yxatdan sinf va fan tanlaydi.
// Fan qoidasi `TeacherAssignmentsService.assertSubject` bilan bir xil: rahbarlik sinfida, fani belgilanmagan yoki
// boshlang'ich (PRIMARY) yuklamada — istalgan fan (`anySubject`).

import { SchoolSubjectKey } from '@prisma/client';
import { compareClasses } from '../common/list-query';

type ClassRow = { id: string; name: string; grade: number; letter: string };
type TeachingRow = { classId: string; subject: SchoolSubjectKey | null };

export interface TeachingItem {
  classId: string;
  className: string;
  grade: number;
  /** Dars yuklamasidagi fanlar (katalog tartibida, takrorsiz). */
  subjects: SchoolSubjectKey[];
  homeroom: boolean;
  /** Istalgan fan berilishi mumkin — ilova to'liq fanlar ro'yxatini ko'rsatadi. */
  anySubject: boolean;
}

const SUBJECT_ORDER: readonly SchoolSubjectKey[] = Object.values(SchoolSubjectKey);

export function teachingItems(classes: readonly ClassRow[], rows: readonly TeachingRow[], homeroomClassIds: readonly string[]): TeachingItem[] {
  return [...classes].sort(compareClasses).map((c) => {
    const own = rows.filter((r) => r.classId === c.id);
    const subjects = SUBJECT_ORDER.filter((s) => own.some((r) => r.subject === s));
    const homeroom = homeroomClassIds.includes(c.id);
    const anySubject = homeroom || own.some((r) => r.subject === null || r.subject === SchoolSubjectKey.PRIMARY);
    return { classId: c.id, className: c.name, grade: c.grade, subjects, homeroom, anySubject };
  });
}
