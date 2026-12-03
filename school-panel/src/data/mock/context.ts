import { getSession } from '@/auth/session';
import { type Permission, roleHas, ROLES, type Scope } from '@/auth/permissions';
import type { AuditLog, AuditModule, RoleKey } from '@/data/contracts';
import { ServiceError } from '@/data/contracts';
import { sleep } from '@/lib/utils';
import { toLocalIso } from './calendar';
import { clockNow } from './clock';
import { getTables } from './db';
import { boundClassIds, staffScopeOf } from './staff-scope';
import type { Tables } from './tables';

/**
 * Servis chaqiruvidagi foydalanuvchi — backend `SchoolActor` bilan bir xil mantiq. Sinf doirasi RUXSATGA bog'liq
 * (TZ P14): fan o'qituvchisi ruxsatlari dars yuklamasi bor sinflarda, sinf rahbari ruxsatlari faqat o'z sinfida —
 * shuning uchun har bir doira so'rovi qaysi ruxsat uchun ekanini aytadi.
 */
export type Actor = {
  staffId: string;
  name: string;
  role: RoleKey;
  scope: Scope;
  /** Dars yuklamasi bor sinflar (fan o'qituvchisi vakolati). */
  teachingClassIds: string[];
  /** Xodim sinf rahbari bo'lgan sinflar (`SchoolClass.homeroomStaffId`). */
  homeroomClassIds: string[];
};

export function currentActor(): Actor {
  const session = getSession();
  if (!session) throw new ServiceError('FORBIDDEN', 'not authenticated');
  const tables = getTables();
  const staff = tables.staff.find((s) => s.id === session.staffId);
  return {
    staffId: session.staffId,
    name: staff?.fullName ?? session.username,
    role: session.role,
    scope: ROLES[session.role].scope,
    ...staffScopeOf({ id: session.staffId, classIds: staff?.classIds ?? [] }, tables.classes),
  };
}

export function assertCan(actor: Actor, permission: Permission): void {
  if (!roleHas(actor.role, permission)) throw new ServiceError('FORBIDDEN', permission);
}

/** Kamida bittasi bo'lsa yetarli (backend `assertCanAny` bilan bir xil). */
export function assertCanAny(actor: Actor, permissions: readonly Permission[]): void {
  if (!permissions.some((p) => roleHas(actor.role, p))) throw new ServiceError('FORBIDDEN', permissions.join('|'));
}

/** Butun maktab doirasidagi xodim (direktor, admin, psixolog, navbatchi, buxgalter) — sinf bilan cheklanmaydi. */
export function isSchoolWide(actor: Pick<Actor, 'scope'>): boolean {
  return actor.scope === 'SCHOOL';
}

/**
 * `permission` amal qiladigan sinflar: `null` — butun maktab; ruxsat bo'lmasa — bo'sh. Fan o'qituvchisi ruxsati —
 * dars yuklamasi va rahbarlik sinflari, sinf rahbari ruxsati — faqat rahbarlik sinflari.
 */
export function allowedClassIds(actor: Actor, permission: Permission): string[] | null {
  if (isSchoolWide(actor)) return null;
  if (!roleHas(actor.role, permission)) return [];
  return boundClassIds(actor, permission);
}

export function assertClassInScope(actor: Actor, permission: Permission, classId: string): void {
  const allowed = allowedClassIds(actor, permission);
  if (allowed && !allowed.includes(classId)) throw new ServiceError('FORBIDDEN', `class ${classId}`);
}

export function inScope<T extends { classId: string }>(actor: Actor, permission: Permission, items: readonly T[]): T[] {
  const allowed = allowedClassIds(actor, permission);
  return allowed ? items.filter((i) => allowed.includes(i.classId)) : [...items];
}

let seq = 0;
export function newId(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}${seq.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

/** Har o'zgarish — audit jurnaliga (kim, nima, qachon, oldin/keyin). */
export function writeAudit(
  tables: Tables,
  actor: Actor,
  module: AuditModule,
  action: string,
  summary: string,
  entityId: string | null = null,
  before: unknown = null,
  after: unknown = null,
  /** Tarjima parametrlari: audit sahifasi `audit.actions.<action>` kalitini shular bilan render qiladi. */
  params?: Record<string, string | number>,
): void {
  const entry: AuditLog = {
    id: newId('aud'),
    // Demo soati bo'yicha (ssenariyda panel ko'rsatayotgan vaqt bilan mos), mahalliy format.
    at: toLocalIso(clockNow()),
    actorId: actor.staffId,
    actorName: actor.name,
    module,
    action,
    entityId,
    summary,
    ...(params ? { params } : {}),
    before,
    after,
  };
  tables.audit.push(entry);
}

/** Tarmoq kechikishini taqlid qilish (yuklanish holatlari ko'rinsin). Testda 0. */
let latencyEnabled = true;
export function setLatencyEnabled(enabled: boolean): void {
  latencyEnabled = enabled;
}
export async function latency(min = 120, max = 300): Promise<void> {
  if (!latencyEnabled) return;
  await sleep(min + Math.random() * (max - min));
}
