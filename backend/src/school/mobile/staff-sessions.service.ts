// Xodim sessiyalari (TZ U06): «Qurilmalarim» — o'z sessiyalarini ko'rish va bekor qilish (panel va ilova), direktor /
// admin — xodimni «Ilovadan chiqarish». Bekor qilingan telefon keyingi aloqada `SESSION_REVOKED` oladi va tozalanadi
// (push orqali tozalash — P17).

import { Injectable } from '@nestjs/common';
import { SchoolSessionChannel } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { forbidden, notFound } from '../common/school-errors';
import { StaffPushService } from './staff-push.service';

/** Sessiya ko'rinishi: sir, xesh, kalit va IP yo'q. */
export interface StaffSessionView {
  id: string;
  channel: SchoolSessionChannel;
  /** MOBILE: qurilma nomi; WEB: brauzer (User-Agent). */
  deviceName: string | null;
  devicePlatform: string | null;
  appVersion: string | null;
  userAgent: string | null;
  createdAt: Date;
  lastUsedAt: Date;
  current: boolean;
}

const sessionViewSelect = {
  id: true,
  channel: true,
  deviceName: true,
  devicePlatform: true,
  appVersion: true,
  userAgent: true,
  createdAt: true,
  lastUsedAt: true,
} as const;

@Injectable()
export class StaffSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly push: StaffPushService,
  ) {}

  /** O'zining faol sessiyalari — oxirgi ishlatilgani birinchi. */
  async list(actor: SchoolActor): Promise<{ items: StaffSessionView[] }> {
    const rows = await this.prisma.schoolStaffSession.findMany({
      where: { staffId: actor.staffId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: sessionViewSelect,
      orderBy: { lastUsedAt: 'desc' },
    });
    return { items: rows.map((row) => ({ ...row, current: row.id === actor.sessionId })) };
  }

  /** O'z sessiyasini yopish (joriysini ham — chiqish). Boshqa xodimning sessiyasi — 404. */
  async revokeOwn(actor: SchoolActor, id: string): Promise<void> {
    const session = await this.prisma.schoolStaffSession.findFirst({
      where: { id, staffId: actor.staffId },
      select: { id: true, revokedAt: true, channel: true, deviceName: true },
    });
    if (!session) throw notFound('session');
    if (session.revokedAt) return;
    await this.prisma.schoolStaffSession.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (session.channel === 'MOBILE') await this.push.wipeRevoked(actor.staffId);
    const device = session.deviceName ?? (session.channel === 'MOBILE' ? 'ilova' : 'brauzer');
    await this.audit.write(actor, {
      module: 'AUTH',
      action: 'auth.sessionRevoke',
      summary: `Sessiya yopildi: ${device}`,
      entityId: id,
      params: { device },
    });
  }

  /**
   * «Ilovadan chiqarish»: xodimning barcha MOBILE sessiyalari yopiladi. Direktorni faqat direktor chiqaradi (admin —
   * qolgan xodimlarni). Natija — yopilgan sessiyalar soni.
   */
  async revokeMobile(actor: SchoolActor, staffId: string): Promise<{ revoked: number }> {
    assertCan(actor, 'staff.appAccess');
    const target = await this.prisma.schoolStaff.findFirst({
      where: { id: staffId, schoolId: actor.schoolId },
      select: { id: true, fullName: true, role: true },
    });
    if (!target) throw notFound('staff');
    if (target.role === 'DIRECTOR' && actor.role !== 'DIRECTOR') throw forbidden('staff.appAccess: director');

    const { count } = await this.prisma.schoolStaffSession.updateMany({
      where: { staffId: target.id, channel: 'MOBILE', revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.push.wipeRevoked(target.id);
    await this.audit.write(actor, {
      module: 'STAFF',
      action: 'staff.mobileRevoke',
      summary: `Ilovadan chiqarildi: ${target.fullName}`,
      entityId: target.id,
      params: { name: target.fullName, count },
    });
    return { revoked: count };
  }
}
