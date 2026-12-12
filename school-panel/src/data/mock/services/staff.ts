import { assignPortrait, inferStaffGender } from '@/lib/staff-avatar';
import { type Permission, roleHas, ROLES, type RoleDefinition } from '@/auth/permissions';
import type { AuditLog, AuditModule, ListQuery, Paginated, RoleKey, Staff } from '@/data/contracts';
import { ServiceError } from '@/data/contracts';
import { CLASS_SCOPED_ROLES, staffFormSchema, type StaffInput } from '@/data/schemas/staff';
import {
  normalizeClassName,
  parseStaffImportRows,
  STAFF_IMPORT_MAX_ROWS,
  type StaffImportCandidate,
  type StaffImportContext,
  type StaffImportResult,
} from '@/data/schemas/staff-import';
import { parseOrThrow } from '@/data/schemas/validate';
import { toIsoDate, toLocalIso } from '../calendar';
import { clockNow, clockToday } from '../clock';
import { type Actor, assertCan, currentActor, latency, newId, writeAudit } from '../context';
import { getTables, transact } from '../db';
import { buildIndexes } from '../lookups';
import { runListQuery } from '../query';
import type { Tables } from '../tables';
import { syncTeacherClassIds, syncTeachingAssignments } from '../teaching';

/**
 * `appConnected` — «Parvoz Ustoz» ilovasiga ulangan (faqat haqiqiy rejim; faollik vaqti ataylab yo'q — «Ustoz kafolati»).
 * `deletionRequestedAt` — xodim hisobini o'chirishni so'ragan (TZ U08); `anonymizeAfter` dan keyin ma'lumotlari o'chadi.
 * `anonymized` — ma'lumotlari o'chirilgan («Sobiq xodim»): tahrirlab ham, faollashtirib ham bo'lmaydi.
 */
export type StaffRow = Staff & {
  classNames: string[];
  appConnected?: boolean;
  deletionRequestedAt?: string | null;
  anonymizeAfter?: string | null;
  anonymized?: boolean;
};

/** «Ilovaga ulash» kodi (TZ U01): faqat berilgan paytda ko'rinadi; QR — ilova ochadigan havola. */
export type AppCodeView = {
  code: string;
  qrPayload: string;
  kind: 'FIRST' | 'RESET';
  expiresAt: string;
  staff: { id: string; fullName: string; position: string };
  school: { name: string; code: string };
};

export type StaffSummary = { total: number; active: number; inactive: number; demo: number; byRole: Record<RoleKey, number> };

export type AuditFilter = ListQuery & { module?: AuditModule; actorId?: string; from?: string; to?: string };

/** `position` — lavozim («Matematika oʻqituvchisi»): jadvalda o'qituvchini fani bo'yicha taklif qilish uchun (eski backend yubormaydi). */
export type StaffOption = { id: string; fullName: string; role: RoleKey; position?: string };

const EXPORT_PAGE_LIMIT = 500;
const OPTIONS_PERMISSIONS: readonly Permission[] = ['staff.view', 'classes.manage'];

function assertCanAny(actor: Actor, permissions: readonly Permission[]): void {
  if (!permissions.some((p) => roleHas(actor.role, p))) throw new ServiceError('FORBIDDEN', permissions.join('|'));
}

/** Yozuv vaqti (ms). Eski UTC (`…Z`) va yangi mahalliy formatlar aralash bo'lishi mumkin. */
function auditTime(entry: AuditLog): number {
  const ms = Date.parse(entry.at);
  return Number.isNaN(ms) ? 0 : ms;
}

/** Yozuvning MAHALLIY kalendar sanasi — sana filtrlari uchun. */
function auditLocalDate(entry: AuditLog): string {
  return toIsoDate(new Date(auditTime(entry)));
}

/**
 * Bola ovozi (CARE) yozuvlari faqat shaxsiy murojaatlarga ruxsati bor rolga
 * ko'rinadi — direktor/admin audit orqali ham ko'rmaydi.
 */
function inDateRange(date: string, from?: string, to?: string): boolean {
  return (!from || date >= from) && (!to || date <= to);
}

function visibleAudit(actor: Actor): AuditLog[] {
  const all = getTables().audit;
  return roleHas(actor.role, 'care.individual') ? all : all.filter((a) => a.module !== 'CARE');
}

/** Sinf doirasi faqat sinf rahbari va o'qituvchida; boshqa rollarda sinflar tozalanadi. */
function normalizeClassIds(t: Tables, role: RoleKey, classIds: readonly string[]): string[] {
  if (!(CLASS_SCOPED_ROLES as readonly RoleKey[]).includes(role)) return [];
  const unique = [...new Set(classIds)];
  if (unique.some((id) => !t.classes.some((c) => c.id === id))) throw new ServiceError('VALIDATION', 'classIds');
  return unique;
}

/**
 * Sinf rahbari ↔ sinf bog'lanishini sinxronlash: xodim sinflarining
 * `homeroomStaffId`'si shu xodimga o'tadi, oldingi rahbardan sinf olinadi.
 */
function syncHomeroom(t: Tables, staff: Staff): void {
  const owns = new Set(staff.role === 'HOMEROOM' ? staff.classIds : []);
  t.classes = t.classes.map((c) => {
    if (owns.has(c.id)) return c.homeroomStaffId === staff.id ? c : { ...c, homeroomStaffId: staff.id };
    return c.homeroomStaffId === staff.id ? { ...c, homeroomStaffId: null } : c;
  });
  if (owns.size === 0) return;
  t.staff = t.staff.map((s) =>
    s.id !== staff.id && s.role === 'HOMEROOM' && s.classIds.some((c) => owns.has(c))
      ? { ...s, classIds: s.classIds.filter((c) => !owns.has(c)) }
      : s,
  );
}

/**
 * O'tish davri (TZ P14, backend `syncTeachingAssignments`): fan o'qituvchisining formadagi sinflari — ochiq dars yuklamasi
 * (yangi sinf — fan belgilanmagan yuklama, olib tashlangan sinf yoki boshqa rol — yuklama kecha bilan tugaydi). Keyin forma
 * sinflari ochiq yuklamalardan qayta olinadi (yuklama — yagona manba).
 */
function syncTeaching(t: Tables, actor: Actor, staff: Staff, previousRole: RoleKey | null): Staff {
  const today = clockToday();
  syncTeachingAssignments(
    t,
    { staffId: staff.id, previousRole, role: staff.role, classIds: staff.classIds, actorStaffId: actor.staffId },
    today,
    toLocalIso(clockNow()),
    () => newId('ta'),
  );
  syncTeacherClassIds(t, staff.id, today);
  return t.staff.find((s) => s.id === staff.id) ?? staff;
}

/** Import tekshiruvi uchun: sinflar (rahbari bormi) va xodimlar telefoni (`+998XXXXXXXXX`). */
function importContext(t: Tables): StaffImportContext {
  return {
    classes: new Map(t.classes.map((c) => [normalizeClassName(c.name), { id: c.id, name: c.name, hasHomeroom: c.homeroomStaffId !== null }])),
    existingPhones: new Set(t.staff.map((s) => s.phone.replace(/[^\d+]/g, '')).filter(Boolean)),
  };
}

const toReady = (c: StaffImportCandidate) => ({ row: c.row, fullName: c.data.fullName, role: c.data.role, classNames: c.classNames });

function withoutPhoto(staff: Staff): Omit<Staff, 'photo'> {
  const { photo: _photo, ...rest } = staff;
  void _photo;
  return rest;
}

export const staffService = {
  async list(filter: ListQuery & { role?: RoleKey; active?: boolean } = {}): Promise<Paginated<StaffRow>> {
    await latency(80, 160);
    const actor = currentActor();
    assertCan(actor, 'staff.view');
    const t = getTables();
    const idx = buildIndexes(t);
    const rows = t.staff
      .filter((s) => !filter.role || s.role === filter.role)
      .filter((s) => filter.active === undefined || s.active === filter.active)
      .map((s) => ({ ...s, classNames: s.classIds.map((c) => idx.classes.get(c)?.name ?? '').filter(Boolean) }));
    return runListQuery(rows, filter, {
      searchText: (s) => `${s.fullName} ${s.position} ${s.phone} ${s.email} ${s.classNames.join(' ')}`,
      sorters: { name: (s) => s.fullName, role: (s) => s.role, position: (s) => s.position },
      defaultSort: 'name',
    });
  },

  /**
   * Ro'yxat tanlovlari (sinf rahbari tanlash va h.k.) — faqat id, ism va rol.
   * Xodimlar katalogi faqat xodimlarni ko'ruvchi yoki sinflarni boshqaruvchiga.
   */
  async options(role?: RoleKey): Promise<StaffOption[]> {
    const actor = currentActor();
    assertCanAny(actor, OPTIONS_PERMISSIONS);
    return getTables()
      .staff.filter((s) => s.active && (!role || s.role === role))
      .map((s) => ({ id: s.id, fullName: s.fullName, role: s.role, position: s.position }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uz'));
  },

  /** Xodimlar statistikasi (sahifa sarlavhasi va rollar jadvali uchun). */
  async summary(): Promise<StaffSummary> {
    await latency(40, 100);
    const actor = currentActor();
    assertCan(actor, 'staff.view');
    const byRole = Object.fromEntries(Object.keys(ROLES).map((k) => [k, 0])) as Record<RoleKey, number>;
    const staff = getTables().staff;
    for (const s of staff) if (s.active) byRole[s.role] += 1;
    const active = staff.filter((s) => s.active).length;
    return { total: staff.length, active, inactive: staff.length - active, demo: staff.filter((s) => s.username).length, byRole };
  },

  async create(input: StaffInput): Promise<Staff> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staff.manage');
    const data = parseOrThrow(staffFormSchema, input);
    return transact((t) => {
      const staff: Staff = {
        id: newId('stf'),
        ...data,
        classIds: normalizeClassIds(t, data.role, data.classIds),
        username: null,
        portrait: assignPortrait(t.staff, data.fullName),
      };
      t.staff = [...t.staff, staff];
      syncHomeroom(t, staff);
      const saved = syncTeaching(t, actor, staff, null);
      writeAudit(t, actor, 'STAFF', 'staff.create', `Xodim qo'shildi: ${saved.fullName}`, saved.id, null, withoutPhoto(saved), { name: saved.fullName });
      return saved;
    });
  },

  /** Excel / CSV import: `dryRun` — faqat tekshiradi; aks holda yaroqli qatorlar bitta yozuvda qo'shiladi. */
  async importRows(rows: string[][], options: { dryRun?: boolean } = {}): Promise<StaffImportResult> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staff.manage');
    if (rows.length === 0 || rows.length > STAFF_IMPORT_MAX_ROWS) throw new ServiceError('VALIDATION', 'rows');
    const dryRun = options.dryRun ?? false;
    if (dryRun) {
      const { candidates, skipped } = parseStaffImportRows(rows, importContext(getTables()));
      return { dryRun, created: 0, ready: candidates.map(toReady), skipped };
    }
    return transact((t) => {
      const { candidates, skipped } = parseStaffImportRows(rows, importContext(t));
      for (const { data } of candidates) {
        const staff: Staff = { id: newId('stf'), ...data, username: null, portrait: assignPortrait(t.staff, data.fullName) };
        t.staff = [...t.staff, staff];
        syncHomeroom(t, staff);
        syncTeaching(t, actor, staff, null);
        writeAudit(t, actor, 'STAFF', 'staff.create', `Xodim qo'shildi: ${staff.fullName}`, staff.id, null, withoutPhoto(staff), { name: staff.fullName });
      }
      if (candidates.length > 0) {
        const summary = `Excel import: ${candidates.length} ta xodim qo'shildi, ${skipped.length} ta qator o'tkazib yuborildi`;
        writeAudit(t, actor, 'STAFF', 'staff.import', summary, null, null, null, { created: candidates.length, skipped: skipped.length });
      }
      return { dryRun, created: candidates.length, ready: candidates.map(toReady), skipped };
    });
  },

  /** Tahrirlash. Faollik `setActive` orqali o'zgaradi; demo hisob roli qulflangan. */
  async update(id: string, input: StaffInput): Promise<Staff> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staff.manage');
    const data = parseOrThrow(staffFormSchema, input);
    return transact((t) => {
      const before = t.staff.find((s) => s.id === id);
      if (!before) throw new ServiceError('NOT_FOUND', id);
      if (before.username && data.role !== before.role) throw new ServiceError('CONFLICT', 'demo account role');
      const genderChanged = inferStaffGender(before.fullName) !== inferStaffGender(data.fullName);
      const next: Staff = {
        ...before,
        ...data,
        active: before.active,
        classIds: normalizeClassIds(t, data.role, data.classIds),
        portrait: genderChanged || !before.portrait ? assignPortrait(t.staff.filter((s) => s.id !== id), data.fullName) : before.portrait,
      };
      t.staff = t.staff.map((s) => (s.id === id ? next : s));
      syncHomeroom(t, next);
      const saved = syncTeaching(t, actor, next, before.role);
      // Rasm baytlari auditga yozilmaydi (localStorage to'lib qolmasin). Rol o'zgarishi — alohida ko'rinish (backend kabi).
      const roleChanged = saved.role !== before.role;
      writeAudit(
        t,
        actor,
        'STAFF',
        'staff.update',
        roleChanged ? `Xodim roli o'zgartirildi: ${saved.fullName}` : `Xodim yangilandi: ${saved.fullName}`,
        id,
        withoutPhoto(before),
        withoutPhoto(saved),
        roleChanged ? { name: saved.fullName, variant: 'role', role: saved.role } : { name: saved.fullName },
      );
      return saved;
    });
  },

  async setActive(id: string, active: boolean): Promise<Staff> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'staff.manage');
    if (id === actor.staffId) throw new ServiceError('CONFLICT', 'self');
    return transact((t) => {
      const before = t.staff.find((s) => s.id === id);
      if (!before) throw new ServiceError('NOT_FOUND', id);
      if (before.username) throw new ServiceError('CONFLICT', 'demo account');
      const next: Staff = { ...before, active };
      t.staff = t.staff.map((s) => (s.id === id ? next : s));
      // Bosmaxona navbatidan chiqadi: faolsiz xodimga karta chop etilmaydi, raqam bo'shaydi.
      if (!active) t.staffCardReservations = (t.staffCardReservations ?? []).filter((r) => r.staffId !== id);
      writeAudit(
        t,
        actor,
        'STAFF',
        active ? 'staff.activate' : 'staff.deactivate',
        `${next.fullName} ${active ? 'faollashtirildi' : 'faolsizlantirildi'}`,
        id,
        { active: before.active },
        { active },
        { name: next.fullName },
      );
      return next;
    });
  },

  /** Panel hisobi (login + vaqtinchalik parol) — faqat haqiqiy rejimda; demo hisoblar qat'iy. */
  async setAccount(id: string, input: { username: string; password: string }): Promise<Staff> {
    void id;
    void input;
    throw new ServiceError('UNKNOWN', 'demo-only');
  },

  async removeAccount(id: string): Promise<Staff> {
    void id;
    throw new ServiceError('UNKNOWN', 'demo-only');
  },

  /**
   * «Parvoz Ustoz»ga ulash va undan chiqarish — faqat haqiqiy rejimda (kod haqiqiy ilova uchun; demo'da ilova yo'q).
   * Server qoidasi demo'da ham: direktor kodini faqat o'zi oladi (403 DIRECTOR_CODE_SELF_ONLY).
   */
  async issueAppCode(id: string): Promise<AppCodeView> {
    const actor = currentActor();
    assertCan(actor, 'staff.appAccess');
    const target = getTables().staff.find((s) => s.id === id);
    if (!target) throw new ServiceError('NOT_FOUND', id);
    if (target.role === 'DIRECTOR' && target.id !== actor.staffId) {
      throw new ServiceError('FORBIDDEN', 'Only the director can issue their own app code', 'DIRECTOR_CODE_SELF_ONLY');
    }
    throw new ServiceError('UNKNOWN', 'demo-only');
  },

  async revokeApp(id: string): Promise<{ revoked: number }> {
    void id;
    throw new ServiceError('UNKNOWN', 'demo-only');
  },

  async roles(): Promise<RoleDefinition[]> {
    const actor = currentActor();
    assertCan(actor, 'staff.view');
    return Object.values(ROLES);
  },
};

export const auditService = {
  async list(filter: AuditFilter = {}): Promise<Paginated<AuditLog>> {
    await latency(80, 160);
    const actor = currentActor();
    assertCan(actor, 'audit.view');
    const rows = visibleAudit(actor)
      .filter((a) => !filter.module || a.module === filter.module)
      .filter((a) => !filter.actorId || a.actorId === filter.actorId)
      .filter((a) => (!filter.from && !filter.to) || inDateRange(auditLocalDate(a), filter.from, filter.to));
    return runListQuery(rows, { sortBy: 'at', sortDir: 'desc', ...filter }, {
      searchText: (a) => `${a.actorName} ${a.summary} ${a.action}`,
      sorters: { at: auditTime, actor: (a) => a.actorName, module: (a) => a.module },
      defaultSort: 'at',
    });
  },

  /** Eksport uchun — filtr bo'yicha barcha yozuvlar (sahifalashsiz). */
  async exportRows(filter: AuditFilter = {}): Promise<AuditLog[]> {
    const out: AuditLog[] = [];
    for (let page = 1; ; page++) {
      const res = await auditService.list({ ...filter, page, limit: EXPORT_PAGE_LIMIT });
      out.push(...res.items);
      if (page >= res.pagination.totalPages) return out;
    }
  },

  async actors(): Promise<Array<{ id: string; name: string }>> {
    const actor = currentActor();
    assertCan(actor, 'audit.view');
    const seen = new Map<string, string>();
    // Bola / ota-ona ilovasi nomidagi yozuvlarda (`actorId: null`) xodim yo'q — filtr ro'yxatiga kirmaydi.
    for (const a of visibleAudit(actor)) if (a.actorId) seen.set(a.actorId, a.actorName);
    return [...seen.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'uz'));
  },
};
