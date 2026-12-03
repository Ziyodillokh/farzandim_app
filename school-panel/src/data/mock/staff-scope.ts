import { classBindingOf, type Permission } from '@/auth/permissions';
import type { IsoDate, SchoolClass } from '@/data/contracts';
import type { MockTeachingAssignment } from './tables';
import { isTeachingActive } from './teaching';

/**
 * Xodimning sinf doirasi (TZ P14, backend `staff-scope.ts` bilan bir xil) — IKKI bog'lanishdan: FAOL dars yuklamasi (fan
 * o'qituvchisi, `teachingAssignments` jadvali) va sinf rahbarligi (`SchoolClass.homeroomStaffId`). Xodim formasidagi
 * `classIds` huquq bermaydi. Bitta joyda: `currentActor()` va bildirishnoma oluvchilari bir xil qoidani ishlatadi.
 */
export type StaffScope = { teachingClassIds: string[]; homeroomClassIds: string[] };

export type ScopeTables = {
  classes: readonly Pick<SchoolClass, 'id' | 'homeroomStaffId'>[];
  teachingAssignments: readonly MockTeachingAssignment[];
};

/** `today` — Toshkent kuni (YYYY-MM-DD): kecha tugagan yoki ertaga boshlanadigan yuklama doiraga kirmaydi. */
export function staffScopeOf(staffId: string, tables: ScopeTables, today: IsoDate): StaffScope {
  const homeroomClassIds = tables.classes.filter((c) => c.homeroomStaffId === staffId).map((c) => c.id);
  const teaching = tables.teachingAssignments.filter((a) => a.staffId === staffId && isTeachingActive(a, today));
  return { teachingClassIds: [...new Set(teaching.map((a) => a.classId))], homeroomClassIds };
}

/**
 * Sinf doirasidagi xodimda `permission` amal qiladigan sinflar (ruxsat borligi alohida tekshiriladi): fan o'qituvchisi
 * ruxsati — dars yuklamasi va rahbarlik sinflari, sinf rahbari ruxsati — faqat rahbarlik sinflari.
 */
export function boundClassIds(scope: StaffScope, permission: Permission): string[] {
  if (classBindingOf(permission) === 'HOMEROOM') return scope.homeroomClassIds;
  return [...new Set([...scope.teachingClassIds, ...scope.homeroomClassIds])];
}
