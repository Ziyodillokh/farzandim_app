// So'rov egasi (panel `context.ts` dagi `Actor` bilan bir xil mantiq): ruxsat va sinf doirasi tekshiruvlari servis
// qatlamida. Sinf doirasi RUXSATGA bog'liq (TZ P14): fan o'qituvchisi ruxsatlari dars yuklamasi bor sinflarda, sinf
// rahbari ruxsatlari faqat o'z sinfida — shuning uchun har bir doira so'rovi qaysi ruxsat uchun ekanini aytadi.
// MOBILE sessiyada (TZ U07) huquq faqat vakolatdan quriladi — `actorCan` va `isSchoolWide` shuni hisobga oladi.

import { SchoolSessionChannel, SchoolStaffRole } from '@prisma/client';
import { forbidden } from '../common/school-errors';
import { classBindingOf, PROTECTED_ROLES, roleHas, SCHOOL_ROLES, SchoolPermission, SchoolScope } from './permissions';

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

type ActorBindings = Pick<SchoolActor, 'teachingClassIds' | 'homeroomClassIds'>;

/**
 * Ruxsat bormi. MOBILE sessiyada (TZ U07) huquq faqat vakolatdan: rol ruxsati VA vakolat beradigan ruxsat — dars
 * yuklamasi yoki rahbarlik fan o'qituvchisi ruxsatlarini, rahbarlik sinf rahbari ruxsatlarini beradi. Telefonda veb
 * paneldagidan ko'p huquq hech qachon bo'lmaydi, maktab miqyosidagi huquq esa telefonga o'tmaydi.
 */
export function actorCan(actor: SchoolActor, permission: SchoolPermission): boolean {
  if (!roleHas(actor.role, permission)) return false;
  return actor.channel !== 'MOBILE' || bindingGrants(actor, permission);
}

function bindingGrants(actor: ActorBindings, permission: SchoolPermission): boolean {
  const homeroom = actor.homeroomClassIds.length > 0;
  if (classBindingOf(permission) === 'HOMEROOM') return homeroom && roleHas('HOMEROOM', permission);
  return homeroom || actor.teachingClassIds.length > 0;
}

export function assertCan(actor: SchoolActor, permission: SchoolPermission): void {
  if (!actorCan(actor, permission)) throw forbidden(permission);
}

export function assertCanAny(actor: SchoolActor, permissions: readonly SchoolPermission[]): void {
  if (!permissions.some((p) => actorCan(actor, p))) throw forbidden(permissions.join('|'));
}

/**
 * Butun maktab doirasidagi xodim (direktor, admin, psixolog, navbatchi, buxgalter) — sinf bilan cheklanmaydi.
 * MOBILE sessiyada hech kim butun maktab doirasida emas (TZ U07): direktor ham telefonda faqat o'z sinflarini ko'radi.
 */
export function isSchoolWide(actor: Pick<SchoolActor, 'role' | 'channel'>): boolean {
  return actor.channel !== 'MOBILE' && SCHOOL_ROLES[actor.role].scope === 'SCHOOL';
}

/** Mobil sessiya rad etilishi sababi (TZ U07): psixolog ishi faqat panelda; vakolatsiz xodimga telefon sessiyasi yo'q. */
export type MobileDenial = 'MOBILE_PANEL_ONLY' | 'MOBILE_NO_ASSIGNMENT';

export function mobileDenial(role: SchoolStaffRole, bindings: ActorBindings): MobileDenial | null {
  if (PROTECTED_ROLES.includes(role)) return 'MOBILE_PANEL_ONLY';
  if (bindings.teachingClassIds.length === 0 && bindings.homeroomClassIds.length === 0) return 'MOBILE_NO_ASSIGNMENT';
  return null;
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
