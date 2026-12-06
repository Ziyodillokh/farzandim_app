// Sokin soatlar sozlamasi (TZ U41): maktab siyosati — panelda (`settings.manage`, jurnalda); o'qituvchining o'z sozlamasi —
// ilovada va panelda (faqat o'zi; maktab siyosatini o'zgartirmaydi).

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { parseOrThrow } from '../common/school-zod';
import { DEFAULT_NOTIFY_POLICY, NotifyPolicy, notifyPolicyInputSchema, NotifyPrefs, notifyPrefsInputSchema, parsePrefs } from './notify-policy';

type Db = Prisma.TransactionClient | PrismaService;

const toPolicy = (row: NotifyPolicy | null): NotifyPolicy =>
  row
    ? { quietFrom: row.quietFrom, quietTo: row.quietTo, quietSunday: row.quietSunday, quietHolidays: row.quietHolidays }
    : { ...DEFAULT_NOTIFY_POLICY };

/** Maktab siyosati (qator yo'q — standart). Dispetcher ham shundan foydalanadi. */
export async function loadNotifyPolicy(db: Db, schoolId: string): Promise<NotifyPolicy> {
  return toPolicy(await db.schoolNotifyPolicy.findUnique({ where: { schoolId } }));
}

@Injectable()
export class NotifyPolicyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
  ) {}

  async getPolicy(actor: SchoolActor): Promise<NotifyPolicy> {
    assertCan(actor, 'settings.manage');
    return loadNotifyPolicy(this.prisma, actor.schoolId);
  }

  async updatePolicy(actor: SchoolActor, body: unknown): Promise<NotifyPolicy> {
    assertCan(actor, 'settings.manage');
    const input = parseOrThrow(notifyPolicyInputSchema, body ?? {});
    return this.prisma.$transaction(async (tx) => {
      const before = await loadNotifyPolicy(tx, actor.schoolId);
      const row = await tx.schoolNotifyPolicy.upsert({
        where: { schoolId: actor.schoolId },
        create: { schoolId: actor.schoolId, ...input, updatedByStaffId: actor.staffId },
        update: { ...input, updatedByStaffId: actor.staffId },
      });
      const after = toPolicy(row);
      await this.audit.write(
        actor,
        {
          module: 'SETTINGS',
          action: 'notifyPolicy.update',
          summary: `Sokin soatlar: ${after.quietFrom}–${after.quietTo}`,
          entityId: actor.schoolId,
          before,
          after,
          params: { from: after.quietFrom, to: after.quietTo },
        },
        tx,
      );
      return after;
    });
  }

  /** O'qituvchining o'zi uchun: maktab siyosati (faqat ko'rish) va o'z sozlamasi. */
  async getMine(actor: SchoolActor): Promise<{ school: NotifyPolicy; prefs: NotifyPrefs }> {
    const [school, staff] = await Promise.all([
      loadNotifyPolicy(this.prisma, actor.schoolId),
      this.prisma.schoolStaff.findUniqueOrThrow({ where: { id: actor.staffId }, select: { notifyPrefs: true } }),
    ]);
    return { school, prefs: parsePrefs(staff.notifyPrefs) };
  }

  /** Butun sozlamani almashtiradi (bo'sh obyekt — shaxsiy sozlama yo'q, maktab siyosati amal qiladi). */
  async updateMine(actor: SchoolActor, body: unknown): Promise<{ school: NotifyPolicy; prefs: NotifyPrefs }> {
    const prefs = parseOrThrow(notifyPrefsInputSchema, body ?? {});
    await this.prisma.schoolStaff.update({ where: { id: actor.staffId }, data: { notifyPrefs: prefs } });
    return { school: await loadNotifyPolicy(this.prisma, actor.schoolId), prefs };
  }
}
