// Xodim kartasi partiyasi — o'quvchilarnikidek: 1) tanlangan xodimlarga 10 xonali raqam ajratiladi
// (bosmaxona ro'yxati + rasmlar); 2) chop etilgan kartalar chipi ketma-ket tegizib yoki ta'minotchi
// fayli (raqam ↔ UID) bilan bog'lanadi va oddiy xodim kartasi (`StaffCardsService.issue`) bo'ladi.
// Ruxsat: `staffTime.manage`.

import { HttpException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { CardKeyService } from './card-keys.service';
import { restoreAuditEntry, restoreCardNumbers, restoreRejected } from './card-number-restore';
import { CardImportResult } from './card-reservations.service';
import { normalizeUid } from './card-sun';
import { cardBindSchema, cardImportSchema, staffCardReserveSchema, staffCardRestoreSchema } from './cards.schemas';
import { cardConflict, freshCardNumbers } from './cards.service';
import { StaffCardsService } from './staff-cards.service';

const include = { staff: { select: { id: true, fullName: true, position: true, role: true, active: true } } } as const;
type Row = Prisma.SchoolStaffCardReservationGetPayload<{ include: typeof include }>;
/** Rasm bor — bo'sh satr ham «rasm yo'q» (jadvaldagi «Rasm» ustuni va ZIP bir xil bo'lishi uchun). */
const HAS_PHOTO: Prisma.SchoolStaffWhereInput = { photo: { not: null }, NOT: { photo: '' } };

function toView(row: Row, withPhoto: ReadonlySet<string>) {
  return {
    id: row.id,
    number: row.number,
    staffId: row.staffId,
    staffName: row.staff.fullName,
    position: row.staff.position,
    role: row.staff.role,
    hasPhoto: withPhoto.has(row.staffId),
    createdAt: row.createdAt,
  };
}

function errorCode(error: unknown): string {
  if (error instanceof HttpException) {
    const body = error.getResponse();
    if (typeof body === 'object' && body && 'code' in body && typeof body.code === 'string') return body.code;
  }
  return 'ERROR';
}

@Injectable()
export class StaffCardReservationsService {
  private readonly logger = new Logger(StaffCardReservationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly keys: CardKeyService,
    private readonly cards: StaffCardsService,
    private readonly audit: SchoolAuditService,
  ) {}

  /** Chop etish navbati: raqam ajratilgan, chipi hali bog'lanmagan xodimlar (familiya bo'yicha). */
  async list(actor: SchoolActor) {
    assertCan(actor, 'staffTime.manage');
    const rows = await this.prisma.schoolStaffCardReservation.findMany({ where: { schoolId: actor.schoolId }, include });
    const withPhoto = await this.withPhoto(rows.map((r) => r.staffId));
    return { items: rows.map((r) => toView(r, withPhoto)).sort((a, b) => a.staffName.localeCompare(b.staffName, 'uz')) };
  }

  /** Tanlangan faol xodimlardan kartasi va raqami yo'qlariga raqam ajratish. */
  async reserve(actor: SchoolActor, input: unknown) {
    assertCan(actor, 'staffTime.manage');
    const { staffIds } = parseOrThrow(staffCardReserveSchema, input);
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`school-card:${actor.schoolId}`}, 0))`;
      const staff = await tx.schoolStaff.findMany({
        where: { schoolId: actor.schoolId, id: { in: staffIds }, active: true, cardReservation: null, cards: { none: { status: 'ACTIVE' } } },
        select: { id: true },
      });
      if (staff.length === 0) return 0;
      const numbers = await freshCardNumbers(tx, staff.length);
      await tx.schoolStaffCardReservation.createMany({ data: staff.map((s, i) => ({ schoolId: actor.schoolId, staffId: s.id, number: numbers[i] })) });
      await this.audit.write(
        actor,
        { module: 'STAFF', action: 'staffCard.reserve', summary: `${staff.length} ta xodimga karta raqami ajratildi`, params: { count: staff.length } },
        tx,
      );
      return staff.length;
    });
    return { created, ...(await this.list(actor)) };
  }

  /** Chop etilgan raqamlarni tiklash — o'quvchilarnikidek (`CardReservationsService.restore`): hammasi yoki hech narsa. */
  async restore(actor: SchoolActor, input: unknown) {
    assertCan(actor, 'staffTime.manage');
    const { rows } = parseOrThrow(staffCardRestoreSchema, input);
    const outcome = await this.prisma.$transaction(async (tx) => {
      const result = await restoreCardNumbers(
        tx,
        'STAFF',
        actor.schoolId,
        rows.map((r) => ({ ownerId: r.staffId, number: r.number })),
      );
      if (result.problems.length > 0) throw restoreRejected(result.problems);
      if (result.created > 0) await this.audit.write(actor, restoreAuditEntry('STAFF', result.created), tx);
      return result;
    });
    return { created: outcome.created, alreadyRestored: outcome.alreadyRestored.length, ...(await this.list(actor)) };
  }

  async cancel(actor: SchoolActor, id: string): Promise<void> {
    assertCan(actor, 'staffTime.manage');
    const { count } = await this.prisma.schoolStaffCardReservation.deleteMany({ where: { id, schoolId: actor.schoolId } });
    if (count === 0) throw notFound(id);
  }

  /** Ketma-ket biriktirish: chop etilgan kartaning chipi shu raqamga bog'lanadi. */
  async bind(actor: SchoolActor, id: string, input: unknown) {
    assertCan(actor, 'staffTime.manage');
    const data = parseOrThrow(cardBindSchema, input);
    const row = await this.prisma.schoolStaffCardReservation.findFirst({ where: { id, schoolId: actor.schoolId }, include });
    if (!row) throw notFound(id);
    if (!row.staff.active) throw cardConflict('STAFF_INACTIVE', 'Staff member is inactive');
    const identity = await this.keys.identify(actor.schoolId, data);
    if (!identity) throw cardConflict('CARD_CODE_INVALID', 'Card code failed verification');
    return this.cards.issue(actor, row.staff, identity, row.id);
  }

  /** Ta'minotchi fayli (kartaga bosilgan raqam ↔ chip UID): har qator alohida, natija qatorma-qator. */
  async importBindings(actor: SchoolActor, input: unknown) {
    assertCan(actor, 'staffTime.manage');
    const { rows } = parseOrThrow(cardImportSchema, input);
    const results: CardImportResult[] = [];
    for (const row of rows) results.push(await this.importRow(actor, row.number.replace(/\s/g, ''), row.uid));
    return { bound: results.filter((r) => r.ok).length, results };
  }

  /** Bosmaxona uchun rasmlar: navbatdagi xodimlarning rasmi (data URL) — fayl nomi karta raqami bilan. */
  async photos(actor: SchoolActor) {
    assertCan(actor, 'staffTime.manage');
    const rows = await this.prisma.schoolStaffCardReservation.findMany({
      where: { schoolId: actor.schoolId, staff: HAS_PHOTO },
      select: { number: true, staff: { select: { photo: true } } },
    });
    return { items: rows.map((r) => ({ number: r.number, photo: r.staff.photo ?? '' })).filter((r) => r.photo) };
  }

  private async importRow(actor: SchoolActor, number: string, rawUid: string): Promise<CardImportResult> {
    const uid = normalizeUid(rawUid);
    if (!uid) return { number, ok: false, code: 'INVALID_UID' };
    const row = await this.prisma.schoolStaffCardReservation.findFirst({ where: { schoolId: actor.schoolId, number }, include });
    if (!row) return { number, ok: false, code: 'RESERVATION_NOT_FOUND' };
    if (!row.staff.active) return { number, ok: false, code: 'STAFF_INACTIVE' };
    try {
      await this.cards.issue(actor, row.staff, { uid, kind: 'UID', counter: null }, row.id);
      return { number, ok: true, code: null };
    } catch (error) {
      if (!(error instanceof HttpException)) this.logger.error(`staff card import row ${number} failed`, error instanceof Error ? error.stack : String(error));
      return { number, ok: false, code: errorCode(error) };
    }
  }

  private async withPhoto(staffIds: string[]): Promise<Set<string>> {
    if (staffIds.length === 0) return new Set();
    const rows = await this.prisma.schoolStaff.findMany({ where: { id: { in: staffIds }, ...HAS_PHOTO }, select: { id: true } });
    return new Set(rows.map((r) => r.id));
  }
}
