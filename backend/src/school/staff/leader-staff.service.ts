// «Rahbar» telefonidagi «Xodimlar» (TZ U58): kim ilovada / ulanmagan, xodim varag'i (vakolatlar), «Vaqtincha to'xtatish»
// (sabab bilan, auditda) va yangi xodim — rol + sinf / fan → QR ulanish kodi. Panel servislari qayta ishlatiladi
// (`StaffService`, `ActivationService`) — qoidalar bir joyda. Javoblarda telefon, e-pochta, login, rasm va boshqa shaxsiy
// sozlamalar yo'q; bitta o'qituvchining faollik sonlari ham yo'q («Ustoz kafolati»: direktor faollikni ko'rmaydi).

import { Injectable, Logger } from '@nestjs/common';
import { SchoolStaff, SchoolStaffRole, SchoolSubjectKey } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay, tashkentDayStart } from '../../common/time/tashkent';
import { actorCan, assertCan, SchoolActor } from '../auth/school-actor';
import { compareUz } from '../common/list-query';
import { conflict, forbidden, invalid, notFound } from '../common/school-errors';
import { msg, parseOrThrow, phoneSchema, requiredText } from '../common/school-zod';
import { ActivationService } from '../mobile/activation.service';
import { isCancelled, openTeachingWhere } from '../teaching/teaching-rules';
import { StaffService } from './staff.service';

/** Telefondan yaratiladigan rollar: rahbar rollari — faqat panelda (2FA bilan), psixolog — faqat operator, qolganlari panelda. */
export const LEADER_CREATABLE_ROLES: readonly SchoolStaffRole[] = ['TEACHER', 'HOMEROOM'];
/** Telefondan to'xtatiladigan / qayta faollashtiriladigan rollar: rahbarlar va psixolog — faqat panelda (bir bosishda emas). */
export const LEADER_SUSPENDABLE_ROLES: readonly SchoolStaffRole[] = ['TEACHER', 'HOMEROOM', 'DUTY', 'ACCOUNTANT'];

const createSchema = z.object({
  fullName: requiredText(80),
  position: requiredText(80),
  phone: phoneSchema,
  role: z.string({ error: msg.required }).trim().min(1, msg.required).max(40, msg.tooLong),
  classIds: z.array(z.string().trim().min(1).max(64)).min(1, msg.atLeastOne).max(30, msg.tooLong),
  subject: z.enum(SchoolSubjectKey, { error: msg.required }).optional(),
});

const suspendSchema = z.object({ reason: requiredText(300) });

const activeMobileSession = () => ({ where: { channel: 'MOBILE' as const, revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true }, take: 1 });

@Injectable()
export class LeaderStaffService {
  private readonly logger = new Logger(LeaderStaffService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly staff: StaffService,
    private readonly activation: ActivationService,
  ) {}

  /** Butun maktab xodimlari (anonimlashtirilganlarsiz): rol, faollik, «ilovada» belgisi va sinflar. */
  async list(actor: SchoolActor) {
    assertCan(actor, 'staff.view');
    const where = { schoolId: actor.schoolId, anonymizedAt: null };
    const [staff, classes, inAppToday] = await Promise.all([
      this.prisma.schoolStaff.findMany({
        where,
        select: { id: true, fullName: true, position: true, role: true, active: true, classes: { select: { classId: true } }, sessions: activeMobileSession() },
      }),
      this.classNames(actor.schoolId),
      // «Bugun ilovada · X / Y» — faqat umumiy son (kim qachon kirgani ko'rsatilmaydi, «Ustoz kafolati»).
      this.prisma.schoolStaff.count({
        where: { ...where, sessions: { some: { channel: 'MOBILE', lastUsedAt: { gte: tashkentDayStart(tashkentDay()) } } } },
      }),
    ]);
    const items = staff
      .map((s) => ({
        id: s.id,
        fullName: s.fullName,
        position: s.position,
        role: s.role,
        active: s.active,
        appConnected: s.sessions.length > 0,
        classNames: s.classes.map((c) => classes.get(c.classId) ?? '').filter(Boolean),
      }))
      .sort((a, b) => compareUz(a.fullName, b.fullName));
    const connected = items.filter((s) => s.appConnected).length;
    return { items, summary: { total: items.length, connected, notConnected: items.length - connected, inAppToday } };
  }

  /** Xodim varag'i: vakolatlar (rahbarlik sinflari, dars yuklamasi fan bilan), to'xtatish sababi. Faollik sonlari yo'q. */
  async card(actor: SchoolActor, id: string) {
    assertCan(actor, 'staff.view');
    const staff = await this.prisma.schoolStaff.findFirst({
      where: { id, schoolId: actor.schoolId, anonymizedAt: null },
      include: { sessions: activeMobileSession() },
    });
    if (!staff) throw notFound(id);
    const [homeroom, assignments, classes] = await Promise.all([
      this.prisma.schoolClass.findMany({ where: { schoolId: actor.schoolId, homeroomStaffId: id }, select: { id: true, name: true } }),
      this.prisma.schoolTeachingAssignment.findMany({
        where: { schoolId: actor.schoolId, staffId: id, ...openTeachingWhere(tashkentDay()) },
        select: { classId: true, subject: true, startsOn: true, endsOn: true },
      }),
      this.classNames(actor.schoolId),
    ]);
    return {
      id: staff.id,
      fullName: staff.fullName,
      position: staff.position,
      role: staff.role,
      active: staff.active,
      appConnected: staff.sessions.length > 0,
      // Sabab — erkin matn: faqat to'xtatishga haqli (direktor) ko'radi; admin — faqat to'xtatilganini.
      suspension: suspensionOf(staff, actorCan(actor, 'staff.manage')),
      homeroomClasses: homeroom.sort((a, b) => compareUz(a.name, b.name)),
      teaching: assignments
        .filter((a) => !isCancelled(a))
        .map((a) => ({ classId: a.classId, className: classes.get(a.classId) ?? '', subject: a.subject }))
        .sort((a, b) => compareUz(a.className, b.className) || String(a.subject).localeCompare(String(b.subject))),
    };
  }

  /** «Vaqtincha to'xtatish» (faqat direktor): telefon sessiyalari yopiladi va tozalanadi (U06), sabab auditda. */
  async suspend(actor: SchoolActor, id: string, input: unknown) {
    assertCan(actor, 'staff.manage');
    const { reason } = parseOrThrow(suspendSchema, input ?? {});
    await this.findSuspendable(actor, id);
    await this.staff.setActive(actor, id, false, reason);
    return this.card(actor, id);
  }

  async resume(actor: SchoolActor, id: string) {
    assertCan(actor, 'staff.manage');
    await this.findSuspendable(actor, id);
    await this.staff.setActive(actor, id, true);
    return this.card(actor, id);
  }

  /** Yangi o'qituvchi / sinf rahbari (faqat direktor) + bir martalik ulanish kodi (QR, 72 soat). */
  async create(actor: SchoolActor, input: unknown) {
    assertCan(actor, 'staff.manage');
    const data = parseOrThrow(createSchema, input ?? {});
    if (!(LEADER_CREATABLE_ROLES as readonly string[]).includes(data.role)) throw invalid('role: LEADER_ROLE_PANEL_ONLY');
    const role = data.role as SchoolStaffRole;
    if (data.subject && role !== 'TEACHER') throw invalid('subject: LEADER_SUBJECT_TEACHER_ONLY');
    // Telefondan bir bosishda boshqa sinf rahbarining sinfi jimgina olinmaydi (panelda — ogohlantirish bilan).
    if (role === 'HOMEROOM') {
      const taken = await this.prisma.schoolClass.count({
        where: { schoolId: actor.schoolId, id: { in: data.classIds }, homeroomStaffId: { not: null } },
      });
      if (taken > 0) throw conflict('homeroom');
    }
    const created = await this.staff.create(actor, {
      fullName: data.fullName,
      position: data.position,
      phone: data.phone,
      role,
      classIds: data.classIds,
    });
    // Fan — yangi (fansiz) yuklamalarga; sinf rahbarining o'z sinfi yuklamasi «Dars yuklamasi»da (panel).
    if (data.subject && role === 'TEACHER') {
      await this.prisma.schoolTeachingAssignment.updateMany({
        where: { schoolId: actor.schoolId, staffId: created.id, subject: null },
        data: { subject: data.subject },
      });
    }
    // Xodim allaqachon yaratilgan: kod berilmasa ham u qaytadi, kod keyin `POST /staff/:id/app-code` bilan.
    const activation = await this.activation.issue(actor, created.id).catch((err: unknown) => {
      this.logger.warn(`yangi xodimga ulanish kodi berilmadi (${created.id}): ${String(err)}`);
      return null;
    });
    return { staff: await this.card(actor, created.id), activation };
  }

  /** To'xtatiladigan xodim: shu maktabda, anonimlashtirilmagan, telefondan to'xtatiladigan rolda (aks holda — panel). */
  private async findSuspendable(actor: SchoolActor, id: string) {
    const staff = await this.prisma.schoolStaff.findFirst({ where: { id, schoolId: actor.schoolId, anonymizedAt: null }, select: { role: true } });
    if (!staff) throw notFound(id);
    if (!LEADER_SUSPENDABLE_ROLES.includes(staff.role)) throw forbidden('staff.manage: panel only');
  }

  private async classNames(schoolId: string): Promise<Map<string, string>> {
    const rows = await this.prisma.schoolClass.findMany({ where: { schoolId }, select: { id: true, name: true } });
    return new Map(rows.map((c) => [c.id, c.name]));
  }
}

function suspensionOf(s: Pick<SchoolStaff, 'active' | 'suspendedReason' | 'suspendedAt'>, showReason: boolean) {
  if (s.active || !s.suspendedAt) return null;
  return { reason: showReason ? s.suspendedReason : null, at: s.suspendedAt.toISOString() };
}
