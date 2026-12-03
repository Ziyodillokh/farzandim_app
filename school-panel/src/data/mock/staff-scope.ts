import { classBindingOf, type Permission } from '@/auth/permissions';
import type { SchoolClass, Staff } from '@/data/contracts';

/**
 * Xodimning sinf doirasi (TZ P14, backend `staff-scope.ts` bilan bir xil) — IKKI bog'lanishdan: dars yuklamasi (fan
 * o'qituvchisi) va sinf rahbarligi (`SchoolClass.homeroomStaffId`). Bitta joyda: `currentActor()` va bildirishnoma
 * oluvchilari bir xil qoidani ishlatadi.
 */
export type StaffScope = { teachingClassIds: string[]; homeroomClassIds: string[] };

/**
 * Demo'da dars yuklamasi jadvali hali yo'q — backend backfill kabi hosil qilinadi: xodimning sinflari (`classIds`)
 * MINUS u rahbar bo'lgan sinflar. Rahbarlik — `classes[].homeroomStaffId === staff.id`.
 */
export function staffScopeOf(
  staff: Pick<Staff, 'id' | 'classIds'>,
  classes: readonly Pick<SchoolClass, 'id' | 'homeroomStaffId'>[],
): StaffScope {
  const homeroomClassIds = classes.filter((c) => c.homeroomStaffId === staff.id).map((c) => c.id);
  const homeroom = new Set(homeroomClassIds);
  return { teachingClassIds: [...new Set(staff.classIds.filter((id) => !homeroom.has(id)))], homeroomClassIds };
}

/**
 * Sinf doirasidagi xodimda `permission` amal qiladigan sinflar (ruxsat borligi alohida tekshiriladi): fan o'qituvchisi
 * ruxsati — dars yuklamasi va rahbarlik sinflari, sinf rahbari ruxsati — faqat rahbarlik sinflari.
 */
export function boundClassIds(scope: StaffScope, permission: Permission): string[] {
  if (classBindingOf(permission) === 'HOMEROOM') return scope.homeroomClassIds;
  return [...new Set([...scope.teachingClassIds, ...scope.homeroomClassIds])];
}
