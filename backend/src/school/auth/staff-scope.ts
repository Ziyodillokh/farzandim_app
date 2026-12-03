// Xodimning sinf doirasi (TZ P14) — IKKI bog'lanishdan: faol dars yuklamasi (fan o'qituvchisi) va sinf rahbarligi
// (`SchoolClass.homeroomStaffId`). Dars jadvali va eski `SchoolStaffClass` huquq bermaydi. Bitta joyda: guard, `/me`,
// bildirishnoma oluvchilari bir xil qoidani ishlatadi.

import { Prisma, SchoolSubjectKey } from '@prisma/client';
import { tashkentDay } from '../../common/time/tashkent';
import { compareClasses } from '../common/list-query';
import { compareSubjects } from '../common/school-subjects';

/** Faol dars yuklamasi: boshlangan va tugamagan (`today` — Toshkent kuni, YYYY-MM-DD). */
export function activeTeachingWhere(today: string): Prisma.SchoolTeachingAssignmentWhereInput {
  return { startsOn: { lte: today }, OR: [{ endsOn: null }, { endsOn: { gte: today } }] };
}

/** Xodim qatoridan sinf doirasini olish uchun `select` bo'lagi. */
export function staffScopeSelect(today: string = tashkentDay()) {
  return {
    homeroomOf: { select: { id: true } },
    teachingAssignments: { where: activeTeachingWhere(today), select: { classId: true } },
  } satisfies Prisma.SchoolStaffSelect;
}

export interface StaffScope {
  teachingClassIds: string[];
  homeroomClassIds: string[];
}

export function scopeOf(row: { homeroomOf: ReadonlyArray<{ id: string }>; teachingAssignments: ReadonlyArray<{ classId: string }> }): StaffScope {
  return {
    teachingClassIds: [...new Set(row.teachingAssignments.map((a) => a.classId))],
    homeroomClassIds: [...new Set(row.homeroomOf.map((c) => c.id))],
  };
}

/** Xodim sinfdagi «shapka»si: sinf rahbari va / yoki fan o'qituvchisi (faol dars yuklamasi). */
export type ClassHat = 'HOMEROOM' | 'TEACHER';
const CLASS_HATS: readonly ClassHat[] = ['HOMEROOM', 'TEACHER'];

/** `/auth/me` sinflari (mobil ilovaga ham — faqat nom, rol va fanlar). */
export interface StaffClassView {
  id: string;
  name: string;
  hats: ClassHat[];
  subjects: SchoolSubjectKey[];
}

const classRefSelect = { id: true, name: true, grade: true, letter: true } as const;

/** `/auth/me` uchun: rahbarlik sinflari va faol yuklamalar — sinf nomi va fani bilan (`scopeOf` ham shu qatorda ishlaydi). */
export function staffClassesSelect(today: string = tashkentDay()) {
  return {
    homeroomOf: { select: classRefSelect },
    teachingAssignments: {
      where: activeTeachingWhere(today),
      select: { classId: true, subject: true, class: { select: classRefSelect } },
    },
  } satisfies Prisma.SchoolStaffSelect;
}

interface ClassRef {
  id: string;
  name: string;
  grade: number;
  letter: string;
}

/**
 * Sinf doirasidagi xodimning sinflari: rahbarlik ∪ faol dars yuklamasi. `hats` — HOMEROOM (rahbar), TEACHER (faol
 * yuklama bor); `subjects` — shu sinfdagi faol yuklamalarning (belgilangan) fanlari. Tartib — sinf raqami, harf.
 */
export function staffClassesOf(row: {
  homeroomOf: ReadonlyArray<ClassRef>;
  teachingAssignments: ReadonlyArray<{ subject: SchoolSubjectKey | null; class: ClassRef }>;
}): StaffClassView[] {
  const homeroom = new Set(row.homeroomOf.map((c) => c.id));
  const refs = new Map<string, ClassRef>([...row.homeroomOf, ...row.teachingAssignments.map((a) => a.class)].map((c) => [c.id, c]));
  return [...refs.values()].sort(compareClasses).map((cls) => {
    const assignments = row.teachingAssignments.filter((a) => a.class.id === cls.id);
    const subjects = [...new Set(assignments.map((a) => a.subject).filter((s): s is SchoolSubjectKey => s !== null))].sort(compareSubjects);
    const hats = CLASS_HATS.filter((hat) => (hat === 'HOMEROOM' ? homeroom.has(cls.id) : assignments.length > 0));
    return { id: cls.id, name: cls.name, hats, subjects };
  });
}
