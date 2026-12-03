// So'rov egasi (panel `context.ts` dagi `Actor` bilan bir xil mantiq): ruxsat va sinf doirasi tekshiruvlari servis
// qatlamida. Sinf doirasi RUXSATGA bog'liq (TZ P14): fan o'qituvchisi ruxsatlari dars yuklamasi bor sinflarda, sinf
// rahbari ruxsatlari faqat o'z sinfida — shuning uchun har bir doira so'rovi qaysi ruxsat uchun ekanini aytadi.

import { SchoolSessionChannel, SchoolStaffRole } from '@prisma/client';
import { forbidden } from '../common/school-errors';
import { classBindingOf, roleHas, SCHOOL_ROLES, SchoolPermission, SchoolScope } from './permissions';

export interface SchoolActor {
  staffId: string;
  schoolId: string;
  sessionId: string;
  name: string;
  role: SchoolStaffRole;
  scope: SchoolScope;
  /** Faol dars yuklamasi bor sinflar (fan o'qituvchisi vakolati). */
  teachingClassIds: string[];
  /** Xodim sinf rahbari bo'lgan sinflar (`SchoolClass.homeroomStaffId`). */
  homeroomClassIds: string[];
  ip?: string;
  /** Sessiya mijozi; yo'q — panel (WEB). */
  channel?: SchoolSessionChannel;
}

export function actorCan(actor: SchoolActor, permission: SchoolPermission): boolean {
  return roleHas(actor.role, permission);
}

export function assertCan(actor: SchoolActor, permission: SchoolPermission): void {
  if (!actorCan(actor, permission)) throw forbidden(permission);
}

export function assertCanAny(actor: SchoolActor, permissions: readonly SchoolPermission[]): void {
  if (!permissions.some((p) => actorCan(actor, p))) throw forbidden(permissions.join('|'));
}

/** Butun maktab doirasidagi xodim (direktor, admin, psixolog, navbatchi, buxgalter) — sinf bilan cheklanmaydi. */
export function isSchoolWide(actor: Pick<SchoolActor, 'role'>): boolean {
  return SCHOOL_ROLES[actor.role].scope === 'SCHOOL';
}

/**
 * `permission` amal qiladigan sinflar: `null` — butun maktab; ruxsat bo'lmasa — bo'sh. Fan o'qituvchisi ruxsati —
 * dars yuklamasi va rahbarlik sinflari, sinf rahbari ruxsati — faqat rahbarlik sinflari.
 */
export function allowedClassIds(actor: SchoolActor, permission: SchoolPermission): string[] | null {
  if (isSchoolWide(actor)) return null;
  if (!actorCan(actor, permission)) return [];
  if (classBindingOf(permission) === 'HOMEROOM') return actor.homeroomClassIds;
  return [...new Set([...actor.teachingClassIds, ...actor.homeroomClassIds])];
}

export function assertClassInScope(actor: SchoolActor, permission: SchoolPermission, classId: string | null): void {
  const allowed = allowedClassIds(actor, permission);
  if (allowed && (!classId || !allowed.includes(classId))) {
    throw forbidden(`class ${classId}`);
  }
}

/** Prisma `where` uchun sinf doirasi (`classId` ustuni bo'lgan jadvallar). */
export function classScopeWhere(actor: SchoolActor, permission: SchoolPermission): { classId?: { in: string[] } } {
  const allowed = allowedClassIds(actor, permission);
  return allowed ? { classId: { in: allowed } } : {};
}
