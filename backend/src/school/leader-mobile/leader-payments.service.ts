// Rahbar telefoni — «To'lovlar» (TZ U60): oy holati, oilalar, ota-ona yuborgan cheklar va javob. Hisob-kitob va
// yozish — panel servislari (`PaymentsService`, `VerificationsService`); bu yerda faqat telefon ko'rinishi (DTO).
// Ko'rish — `payments.view` (direktor va admin), javob / yopish — `payments.manage` (telefonda faqat direktor, R1).
// Summa yo'q: platforma to'lov qabul qilmaydi va qarz hisoblamaydi (TZ 4.5) — faqat eslatma sanalari.

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/database/prisma.service';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { countBy, pageOf } from '../comms/comms-paging';
import { VERIFICATION_STATUSES, verificationFilterSchema } from '../comms/comms.schemas';
import { PaymentsService } from '../comms/payments.service';
import { ReceiptService } from '../comms/receipt.service';
import { queryVerifications, VerificationsService } from '../comms/verifications.service';
import { toLeaderPaymentRow, toLeaderVerification } from './leader-views';

@Injectable()
export class LeaderPaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly verifications: VerificationsService,
    private readonly receipts: ReceiptService,
  ) {}

  /** Oy holati: eslatmalar ko'rsatkichlari va javob kutayotgan cheklar. */
  async summary(actor: SchoolActor) {
    assertCan(actor, 'payments.view');
    const [stats, openVerifications] = await Promise.all([
      this.payments.stats(actor, {}),
      this.prisma.schoolVerificationRequest.count({ where: { schoolId: actor.schoolId, status: 'OPEN' } }),
    ]);
    return { ...stats, openVerifications };
  }

  /** Oilalar: panel ro'yxati bilan bir xil filtr (holat, sinf, qidiruv) va sahifalash. */
  async list(actor: SchoolActor, raw: Record<string, unknown>) {
    const page = await this.payments.list(actor, raw);
    return { ...page, items: page.items.map(toLeaderPaymentRow) };
  }

  /** Ota-ona yuborgan cheklar («to'ladim, tekshiring»): ochiqlari birinchi. */
  async verificationList(actor: SchoolActor, raw: Record<string, unknown>) {
    assertCan(actor, 'payments.view');
    const filter = parseOrThrow(verificationFilterSchema, raw);
    const rows = await this.verifications.rows(actor.schoolId);
    const views = rows.map((r) => ({ ...r, view: toLeaderVerification(r.record, r) }));
    const page = pageOf(queryVerifications(views, filter), filter.page, filter.limit);
    return {
      ...page,
      items: page.items.map((r) => r.view),
      counts: countBy(rows, VERIFICATION_STATUSES, (r) => r.status),
    };
  }

  /** Chek rasmi — backend orqali oqim (saqlash kaliti va imzoli havola telefonga chiqmaydi). */
  async receipt(actor: SchoolActor, id: string) {
    assertCan(actor, 'payments.view');
    return this.receipts.readForSchool(actor.schoolId, id);
  }

  /** Javob (ixtiyoriy yangi eslatma sanasi — «tasdiqlash»): faqat `payments.manage`. */
  async answer(actor: SchoolActor, id: string, input: unknown) {
    await this.verifications.answer(actor, id, input);
    return this.one(actor, id);
  }

  async close(actor: SchoolActor, id: string) {
    await this.verifications.close(actor, id);
    return this.one(actor, id);
  }

  private async one(actor: SchoolActor, id: string) {
    const row = (await this.verifications.rows(actor.schoolId)).find((r) => r.record.id === id);
    if (!row) throw notFound(id);
    return toLeaderVerification(row.record, row);
  }
}
