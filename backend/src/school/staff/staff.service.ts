// Xodimlar (panel `staffService`) + panel hisobi (login / parol) boshqaruvi.

import { Injectable } from '@nestjs/common';
import { Prisma, SchoolStaff, SchoolStaffRole } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { CLASS_SCOPED_ROLES, isProtectedRole, SCHOOL_ROLES } from '../auth/permissions';
import { assertCan, assertCanAny, SchoolActor } from '../auth/school-actor';
import { hashStaffPassword } from '../auth/school-auth.service';
import { compareUz, runListQuery } from '../common/list-query';
import { SchoolAuditService } from '../common/school-audit.service';
import { conflict, forbidden, invalid, notFound } from '../common/school-errors';
import { staffAccountSchema, staffFormSchema } from '../common/school-schemas';
import { ListQuery, listQuerySchema, parseOrThrow } from '../common/school-zod';
import { StaffPushService } from '../mobile/staff-push.service';
import { normalizeClassName } from '../students/student-import';
import { parseStaffImportRows, StaffImportContext, staffImportSchema } from './staff-import';
import { STAFF_DELETION_GRACE_MS, STAFF_DELETION_KIND } from './staff-deletion.service';
import { lockSchoolTeaching, mirrorTeachingClasses, syncTeachingAssignments } from './teaching-sync';

type StaffWithClasses = SchoolStaff & { classes: { classId: string }[] };
type Db = Prisma.TransactionClient | PrismaService;

/** Import bitta tranzaksiyada; katta maktabda ham (≤500 xodim) shu vaqtga sig'adi. */
const IMPORT_TX_TIMEOUT_MS = 60_000;

export function toStaffView(s: StaffWithClasses) {
  return {
    id: s.id,
    fullName: s.fullName,
    position: s.position,
    role: s.role,
    phone: s.phone,
    email: s.email,
    classIds: s.classes.map((c) => c.classId),
    username: s.username,
    active: s.active,
    photo: s.photo,
    portrait: s.portrait ?? undefined,
  };
}

/** Audit uchun — rasm baytlarisiz. */
const auditView = (s: StaffWithClasses) => ({ ...toStaffView(s), photo: undefined });

/** Himoyalangan rol (psixolog) — faqat operator beradi. */
const protectedRole = () => forbidden('role: protected');

/** Ro'yxat belgisi (TZ U08): o'chirish so'ralgan (qachon ma'lumot o'chadi) yoki allaqachon anonimlashtirilgan. */
function deletionState(s: SchoolStaff) {
  const pending = s.deletionRequestedAt && !s.anonymizedAt ? s.deletionRequestedAt : null;
  return {
    deletionRequestedAt: pending?.toISOString() ?? null,
    anonymizeAfter: pending ? new Date(pending.getTime() + STAFF_DELETION_GRACE_MS).toISOString() : null,
    anonymized: Boolean(s.anonymizedAt),
  };
}

/** Anonimlashtirilgan («Sobiq xodim», TZ U08) — qayta tiklanmaydi: yangi xodim sifatida qo'shiladi. */
function assertNotAnonymized(staff: SchoolStaff): void {
  if (staff.anonymizedAt) throw conflict('anonymized');
}

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly push: StaffPushService,
  ) {}

  async list(actor: SchoolActor, rawQuery: Record<string, unknown>) {
    assertCan(actor, 'staff.view');
    const query: ListQuery = parseOrThrow(listQuerySchema, rawQuery);
    const role = rawQuery.role as SchoolStaffRole | undefined;
    const active =
      rawQuery.active === undefined ? undefined : rawQuery.active === true || rawQuery.active === 'true';
    const [staff, classes] = await Promise.all([
      this.prisma.schoolStaff.findMany({
        where: { schoolId: actor.schoolId, ...(role && { role }), ...(active !== undefined && { active }) },
        include: {
          classes: { select: { classId: true } },
          // «Parvoz Ustoz» ulanganmi — faqat bor / yo'q («Ustoz kafolati»: ilovadagi faollik rahbarga ko'rinmaydi).
          sessions: { where: { channel: 'MOBILE', revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true }, take: 1 },
        },
      }),
      this.classNames(actor.schoolId),
    ]);
    const rows = staff.map(({ sessions, ...s }) => {
      const view = toStaffView(s);
      return {
        ...view,
        classNames: view.classIds.map((c) => classes.get(c) ?? '').filter(Boolean),
        appConnected: sessions.length > 0,
        ...deletionState(s),
      };
    });
    return runListQuery(rows, query, {
      searchText: (s) => `${s.fullName} ${s.position} ${s.phone} ${s.email} ${s.classNames.join(' ')}`,
      sorters: { name: (s) => s.fullName, role: (s) => s.role, position: (s) => s.position },
      defaultSort: 'name',
    });
  }

  /** Tanlovlar (sinf rahbari tanlash va h.k.). */
  async options(actor: SchoolActor, role?: SchoolStaffRole) {
    assertCanAny(actor, ['staff.view', 'classes.manage']);
    const staff = await this.prisma.schoolStaff.findMany({
      where: { schoolId: actor.schoolId, active: true, ...(role && { role }) },
      select: { id: true, fullName: true, role: true, position: true },
    });
    return staff.sort((a, b) => compareUz(a.fullName, b.fullName));
  }

  async summary(actor: SchoolActor) {
    assertCan(actor, 'staff.view');
    const staff = await this.prisma.schoolStaff.findMany({
      where: { schoolId: actor.schoolId },
      select: { role: true, active: true, username: true },
    });
    const byRole = Object.fromEntries(Object.keys(SCHOOL_ROLES).map((k) => [k, 0])) as Record<SchoolStaffRole, number>;
    for (const s of staff) if (s.active) byRole[s.role] += 1;
    const active = staff.filter((s) => s.active).length;
    return {
      total: staff.length,
      active,
      inactive: staff.length - active,
      demo: staff.filter((s) => s.username).length,
      byRole,
    };
  }

  roles(actor: SchoolActor) {
    assertCan(actor, 'staff.view');
    return Object.values(SCHOOL_ROLES);
  }

  async create(actor: SchoolActor, input: unknown) {
    assertCan(actor, 'staff.manage');
    const data = parseOrThrow(staffFormSchema, input);
    if (isProtectedRole(data.role)) throw protectedRole();
    return this.prisma.$transaction(async (tx) => {
      const classIds = await normalizeClassIds(tx, actor.schoolId, data.role, data.classIds);
      const staff = await tx.schoolStaff.create({
        data: {
          schoolId: actor.schoolId,
          fullName: data.fullName,
          position: data.position,
          role: data.role,
          phone: data.phone,
          email: data.email,
          active: data.active,
          classes: { create: classIds.map((classId) => ({ classId })) },
        },
        include: { classes: { select: { classId: true } } },
      });
      await syncHomeroom(tx, staff.id, staff.role, classIds);
      await lockSchoolTeaching(tx, actor.schoolId);
      await syncTeachingAssignments(tx, {
        schoolId: actor.schoolId,
        staffId: staff.id,
        previousRole: null,
        role: staff.role,
        classIds,
        actorStaffId: actor.staffId,
      });
      await mirrorTeachingClasses(tx, staff.id);
      const mirroredOnCreate = await tx.schoolStaffClass.findMany({ where: { staffId: staff.id }, select: { classId: true } });
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: 'staff.create',
          summary: `Xodim qo'shildi: ${staff.fullName}`,
          entityId: staff.id,
          after: auditView(staff),
          params: { name: staff.fullName },
        },
        tx,
      );
      return toStaffView({ ...staff, classes: mirroredOnCreate });
    });
  }

  /**
   * Excel / CSV import. `dryRun` — faqat tekshiradi (panel oldindan ko'rsatadi);
   * aks holda yaroqli qatorlar bitta tranzaksiyada yaratiladi. Maktab bo'yicha
   * qulf: bir vaqtdagi ikki import (ikki tab, qayta yuborish) navbat bilan —
   * ikkinchisi birinchisining telefonlarini «bor» deb ko'radi. Tekshiruv qulfdan
   * keyin qayta bajariladi; sinf rahbarligi faqat bo'sh sinfga yoziladi (forma
   * orqali shu orada band qilingan sinf — 409, import butunlay bekor).
   */
  async importRows(actor: SchoolActor, input: unknown) {
    assertCan(actor, 'staff.manage');
    const { rows, dryRun } = parseOrThrow(staffImportSchema, input);
    const run = async (db: Db, write: boolean) => {
      const { candidates, skipped } = parseStaffImportRows(rows, await importContext(db, actor.schoolId));
      const ready = candidates.map((c) => ({ row: c.row, fullName: c.data.fullName, role: c.data.role, classNames: c.classNames }));
      if (!write || candidates.length === 0) return { dryRun, created: 0, ready, skipped };
      for (const { data } of candidates) {
        const staff = await db.schoolStaff.create({
          data: { ...staffData(data), schoolId: actor.schoolId, classes: { create: data.classIds.map((classId) => ({ classId })) } },
          include: { classes: { select: { classId: true } } },
        });
        if (staff.role === 'HOMEROOM') {
          const claimed = await db.schoolClass.updateMany({
            where: { id: { in: data.classIds }, schoolId: actor.schoolId, homeroomStaffId: null },
            data: { homeroomStaffId: staff.id },
          });
          if (claimed.count !== data.classIds.length) throw conflict('homeroom');
        }
        await syncHomeroom(db, staff.id, staff.role, data.classIds);
        await lockSchoolTeaching(db, actor.schoolId);
        await syncTeachingAssignments(db, {
          schoolId: actor.schoolId,
          staffId: staff.id,
          previousRole: null,
          role: staff.role,
          classIds: data.classIds,
          actorStaffId: actor.staffId,
        });
        await mirrorTeachingClasses(db, staff.id);
        await this.audit.write(
          actor,
          {
            module: 'STAFF',
            action: 'staff.create',
            summary: `Xodim qo'shildi: ${staff.fullName}`,
            entityId: staff.id,
            after: auditView(staff),
            params: { name: staff.fullName },
          },
          db,
        );
      }
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: 'staff.import',
          summary: `Excel import: ${candidates.length} ta xodim qo'shildi, ${skipped.length} ta qator o'tkazib yuborildi`,
          params: { created: candidates.length, skipped: skipped.length },
        },
        db,
      );
      return { dryRun, created: candidates.length, ready, skipped };
    };
    if (dryRun) return run(this.prisma, false);
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`staff-import:${actor.schoolId}`}, 0))`;
        return run(tx, true);
      },
      { timeout: IMPORT_TX_TIMEOUT_MS },
    );
  }

  /** Tahrirlash. Faollik `setActive` orqali; o'z rolini o'zgartirib bo'lmaydi. */
  async update(actor: SchoolActor, id: string, input: unknown) {
    assertCan(actor, 'staff.manage');
    const data = parseOrThrow(staffFormSchema, input);
    return this.prisma.$transaction(async (tx) => {
      const before = await this.find(tx, actor.schoolId, id);
      assertNotAnonymized(before);
      if (id === actor.staffId && data.role !== before.role) throw conflict('self role');
      // Himoyalangan rolga ko'tarish yo'q (pasaytirish — kirishni olib tashlaydi, ruxsat).
      if (isProtectedRole(data.role) && !isProtectedRole(before.role)) throw protectedRole();
      const classIds = await normalizeClassIds(tx, actor.schoolId, data.role, data.classIds);
      await tx.schoolStaffClass.deleteMany({ where: { staffId: id } });
      const next = await tx.schoolStaff.update({
        where: { id },
        data: {
          fullName: data.fullName,
          position: data.position,
          role: data.role,
          phone: data.phone,
          email: data.email,
          classes: { create: classIds.map((classId) => ({ classId })) },
          // Rol o'zgarsa — ruxsatlar o'zgaradi: eski tokenlar bekor.
          ...(data.role !== before.role && { tokenVersion: { increment: 1 } }),
        },
        include: { classes: { select: { classId: true } } },
      });
      await syncHomeroom(tx, id, next.role, classIds);
      await lockSchoolTeaching(tx, actor.schoolId);
      await syncTeachingAssignments(tx, {
        schoolId: actor.schoolId,
        staffId: id,
        previousRole: before.role,
        role: next.role,
        classIds,
        actorStaffId: actor.staffId,
      });
      await mirrorTeachingClasses(tx, id);
      // Formadagi sinflar yuklamaga tenglashtirildi — javob haqiqiy ro'yxat bilan.
      const mirrored = await tx.schoolStaffClass.findMany({ where: { staffId: id }, select: { classId: true } });
      // Rol o'zgarishi — alohida ko'rinish (`variant: 'role'`): panelda o'z matni, rahbar telefonida «Sezgir» filtri (U61).
      const roleChanged = next.role !== before.role;
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: 'staff.update',
          summary: roleChanged ? `Xodim roli o'zgartirildi: ${next.fullName}` : `Xodim yangilandi: ${next.fullName}`,
          entityId: id,
          before: auditView(before),
          after: auditView(next),
          params: roleChanged ? { name: next.fullName, variant: 'role', role: next.role } : { name: next.fullName },
        },
        tx,
      );
      return toStaffView({ ...next, classes: mirrored });
    });
  }

  /** `reason` — «Vaqtincha to'xtatish» sababi (TZ U58): xodim varag'ida va auditda; qayta faollashtirish uni tozalaydi. */
  async setActive(actor: SchoolActor, id: string, active: unknown, reason: string | null = null) {
    assertCan(actor, 'staff.manage');
    if (typeof active !== 'boolean') throw invalid('active');
    if (id === actor.staffId) throw conflict('self');
    const view = await this.prisma.$transaction(async (tx) => {
      const before = await this.find(tx, actor.schoolId, id);
      if (active) assertNotAnonymized(before);
      // Hisobni o'chirish so'rovi (TZ U08) kutilayotgan bo'lsa — qayta faollashtirish uni bekor qiladi.
      const cancelsDeletion = active && before.deletionRequestedAt !== null;
      const next = await tx.schoolStaff.update({
        where: { id },
        data: {
          active,
          ...(!active && { tokenVersion: { increment: 1 } }),
          // Sabab va vaqt — faqat faol → faolsiz o'tishda (qayta «faolsiz» qilish avvalgi sababni o'chirmaydi).
          ...(!active && before.active && { suspendedReason: reason, suspendedAt: new Date() }),
          ...(active && { suspendedReason: null, suspendedAt: null }),
          ...(cancelsDeletion && { deletionRequestedAt: null }),
        },
        include: { classes: { select: { classId: true } } },
      });
      // Bekor qilingan so'rov direktor lentasida qolmasin.
      if (cancelsDeletion) {
        await tx.schoolStaffNotification.deleteMany({
          where: { schoolId: actor.schoolId, kind: STAFF_DELETION_KIND, params: { path: ['staffId'], equals: id } },
        });
      }
      if (!active) {
        await tx.schoolStaffSession.updateMany({
          where: { staffId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        // Bosmaxona navbatidan chiqadi: faolsiz xodimga karta chop etilmaydi, raqam bo'shaydi.
        await tx.schoolStaffCardReservation.deleteMany({ where: { staffId: id, schoolId: actor.schoolId } });
      }
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: active ? 'staff.activate' : 'staff.deactivate',
          summary: `${next.fullName} ${active ? 'faollashtirildi' : 'faolsizlantirildi'}`,
          entityId: id,
          before: { active: before.active },
          after: { active, ...(cancelsDeletion && { deletionCancelled: true }) },
          params: { name: next.fullName, ...(!active && reason && { reason }) },
        },
        tx,
      );
      return toStaffView(next);
    });
    // Faolsizlantirilgan xodimning telefoni darhol tozalanadi (TZ U06).
    if (!active) await this.push.wipeRevoked(id);
    return view;
  }

  /** Panel hisobi: login + vaqtinchalik parol (birinchi kirishda almashtiriladi). */
  async setAccount(actor: SchoolActor, id: string, input: unknown) {
    assertCan(actor, 'staff.manage');
    // O'z parolini joriy parolsiz almashtirib bo'lmaydi — profil (`/auth/password`) orqali.
    if (id === actor.staffId) throw conflict('self');
    const data = parseOrThrow(staffAccountSchema, input);
    const passwordHash = await hashStaffPassword(data.password);
    const result = await this.prisma.$transaction(async (tx) => {
      const staff = await this.find(tx, actor.schoolId, id);
      assertNotAnonymized(staff);
      // Himoyalangan xodimning login / parolini direktor o'rnata olmaydi (hisobni egallash).
      if (isProtectedRole(staff.role)) throw protectedRole();
      const taken = await tx.schoolStaff.findUnique({
        where: { schoolId_username: { schoolId: actor.schoolId, username: data.username } },
      });
      if (taken && taken.id !== id) throw conflict('username');
      const next = await tx.schoolStaff.update({
        where: { id },
        data: {
          username: data.username,
          passwordHash,
          mustChangePassword: true,
          failedLogins: 0,
          lockedUntil: null,
          tokenVersion: { increment: 1 },
        },
        include: { classes: { select: { classId: true } } },
      });
      // Parolni tiklash — barcha sessiyalar (zaxira kirish bilan ulangan telefon ham) yopiladi. Yangi panel hisobi —
      // faqat panel sessiyalari: QR bilan ulangan telefon parolga bog'liq emas va o'z holicha qoladi.
      const reset = Boolean(staff.username);
      await tx.schoolStaffSession.updateMany({
        where: { staffId: id, revokedAt: null, ...(!reset && { channel: 'WEB' }) },
        data: { revokedAt: new Date() },
      });
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: reset ? 'staff.accountReset' : 'staff.accountCreate',
          summary: `Panel hisobi: ${next.fullName} (${data.username})`,
          entityId: id,
          params: { name: next.fullName, username: data.username },
        },
        tx,
      );
      return { view: toStaffView(next), reset };
    });
    if (result.reset) await this.push.wipeRevoked(id);
    return result.view;
  }

  async removeAccount(actor: SchoolActor, id: string) {
    assertCan(actor, 'staff.manage');
    if (id === actor.staffId) throw conflict('self');
    return this.prisma.$transaction(async (tx) => {
      const staff = await this.find(tx, actor.schoolId, id);
      const next = await tx.schoolStaff.update({
        where: { id },
        data: {
          username: null,
          passwordHash: null,
          totpEnabled: false,
          totpSecret: null,
          totpLastStep: null,
          tokenVersion: { increment: 1 },
        },
        include: { classes: { select: { classId: true } } },
      });
      // Faqat panel kirishi olinadi; «Parvoz Ustoz» ulanishi alohida boshqariladi («Ilovadan chiqarish»).
      await tx.schoolStaffSession.updateMany({
        where: { staffId: id, revokedAt: null, channel: 'WEB' },
        data: { revokedAt: new Date() },
      });
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: 'staff.accountRemove',
          summary: `Panel hisobi o'chirildi: ${staff.fullName}`,
          entityId: id,
          params: { name: staff.fullName },
        },
        tx,
      );
      return toStaffView(next);
    });
  }

  /**
   * Qatorni qulflab o'qiydi: rol tekshiruvi va yozuv bir navbatda — parallel
   * "pasaytirish + hisob o'rnatish + qayta ko'tarish" himoyalangan rolni chetlab o'tmaydi.
   */
  private async find(tx: Prisma.TransactionClient, schoolId: string, id: string) {
    await tx.$queryRaw`SELECT id FROM school_staff WHERE id = ${id} AND school_id = ${schoolId} FOR UPDATE`;
    const staff = await tx.schoolStaff.findFirst({
      where: { id, schoolId },
      include: { classes: { select: { classId: true } } },
    });
    if (!staff) throw notFound(id);
    return staff;
  }

  private async classNames(schoolId: string): Promise<Map<string, string>> {
    const classes = await this.prisma.schoolClass.findMany({
      where: { schoolId },
      select: { id: true, name: true },
    });
    return new Map(classes.map((c) => [c.id, c.name]));
  }
}

const staffData = (data: { fullName: string; position: string; role: SchoolStaffRole; phone: string; email: string; active: boolean }) => ({
  fullName: data.fullName,
  position: data.position,
  role: data.role,
  phone: data.phone,
  email: data.email,
  active: data.active,
});

/** Import tekshiruvi uchun: maktab sinflari (rahbari bormi) va xodimlar telefoni. */
async function importContext(db: Db, schoolId: string): Promise<StaffImportContext> {
  const [classes, staff] = await Promise.all([
    db.schoolClass.findMany({ where: { schoolId }, select: { id: true, name: true, homeroomStaffId: true } }),
    db.schoolStaff.findMany({ where: { schoolId }, select: { phone: true } }),
  ]);
  return {
    classes: new Map(
      classes.map((c) => [normalizeClassName(c.name), { id: c.id, name: c.name, hasHomeroom: c.homeroomStaffId !== null }]),
    ),
    existingPhones: new Set(staff.map((s) => s.phone.replace(/\s/g, '')).filter(Boolean)),
  };
}

/** Sinf doirasi faqat sinf rahbari / o'qituvchida; sinflar shu maktabniki. */
async function normalizeClassIds(
  tx: Prisma.TransactionClient,
  schoolId: string,
  role: SchoolStaffRole,
  classIds: readonly string[],
): Promise<string[]> {
  if (!CLASS_SCOPED_ROLES.includes(role)) return [];
  const unique = [...new Set(classIds)];
  const found = await tx.schoolClass.count({ where: { schoolId, id: { in: unique } } });
  if (found !== unique.length) throw invalid('classIds');
  return unique;
}

/**
 * Sinf rahbari ↔ sinf: xodim (HOMEROOM) sinflarining `homeroomStaffId`'si
 * shu xodimga o'tadi, oldingi rahbardan sinf olinadi; boshqa rolga o'tsa —
 * rahbarlikdan bo'shaydi.
 */
async function syncHomeroom(
  tx: Db,
  staffId: string,
  role: SchoolStaffRole,
  classIds: string[],
): Promise<void> {
  const owns = role === 'HOMEROOM' ? classIds : [];
  await tx.schoolClass.updateMany({
    where: { homeroomStaffId: staffId, id: { notIn: owns } },
    data: { homeroomStaffId: null },
  });
  if (owns.length === 0) return;
  await tx.schoolClass.updateMany({ where: { id: { in: owns } }, data: { homeroomStaffId: staffId } });
  await tx.schoolStaffClass.deleteMany({
    where: { classId: { in: owns }, staffId: { not: staffId }, staff: { role: 'HOMEROOM' } },
  });
}
