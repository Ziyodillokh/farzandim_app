// Xodim NFC kartalari (panel «Xodimlar davomati» → «Kartalar»): biriktirish, almashtirish,
// bloklash, qayta faollashtirish. O'quvchi kartalari bilan bitta qulf (`school-card:<maktab>`):
// chip maktabda faqat bitta egada (o'quvchi yoki xodim), raqam platformada takrorlanmaydi.
// Ruxsat: ko'rish — `staffTime.view`; o'zgartirish — `staffTime.manage`.

import { Injectable } from '@nestjs/common';
import { Prisma, SchoolCardStatus, SchoolStaffCard } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { AttendanceClock } from './attendance-time';
import { CardIdentity, CardKeyService } from './card-keys.service';
import { uidVariants } from './card-sun';
import { cardBlockSchema, staffCardAssignSchema } from './cards.schemas';
import { assertChipFree, cardConflict, freshCardNumbers, REPLACED_REASON } from './cards.service';

export const staffCardOwnerSelect = { id: true, fullName: true, position: true, role: true, active: true } as const;
type StaffCardWithOwner = SchoolStaffCard & { staff: Prisma.SchoolStaffGetPayload<{ select: typeof staffCardOwnerSelect }> };

export function toStaffCardView(card: StaffCardWithOwner) {
  return {
    id: card.id,
    number: card.number,
    uid: card.uid,
    kind: card.kind,
    status: card.status,
    staffId: card.staffId,
    staffName: card.staff.fullName,
    position: card.staff.position,
    role: card.staff.role,
    issuedAt: card.issuedAt.toISOString(),
    lastTapAt: card.lastTapAt?.toISOString() ?? null,
    blockedAt: card.blockedAt?.toISOString() ?? null,
    blockedReason: card.blockedReason,
  };
}

const include = { staff: { select: staffCardOwnerSelect } } as const;

/** «Kioskda tegizilgan tanilmagan kartalar»: shuncha vaqt ichidagi tegishlar ko'rsatiladi. */
export const RECENT_UNKNOWN_WINDOW_MS = 24 * 3_600_000;
/** Ro'yxatdagi eng ko'p karta (eng yangisi birinchi). */
export const RECENT_UNKNOWN_LIMIT = 20;
/** Shuncha oxirgi tanilmagan tegish ko'rib chiqiladi (bir karta ko'p marta tegizilgan bo'lishi mumkin). */
const RECENT_UNKNOWN_SCAN = 500;

@Injectable()
export class StaffCardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
    private readonly keys: CardKeyService,
  ) {}

  async list(actor: SchoolActor) {
    assertCan(actor, 'staffTime.view');
    const cards = await this.prisma.schoolStaffCard.findMany({
      where: { schoolId: actor.schoolId },
      include,
      orderBy: [{ status: 'asc' }, { issuedAt: 'desc' }],
    });
    return { items: cards.map(toStaffCardView) };
  }

  /**
   * Kioskda yaqinda tegizilgan, hali hech kimga biriktirilmagan kartalar (eng yangisi birinchi). Xodim kirishda kartasini
   * tegizadi («Karta tanilmadi»), rahbar panelda shu ro'yxatdan tanlab biriktiradi — panel kompyuterida o'qigich shart emas.
   */
  async recentUnknown(actor: SchoolActor) {
    assertCan(actor, 'staffTime.manage');
    const since = new Date(this.clock.now().getTime() - RECENT_UNKNOWN_WINDOW_MS);
    const taps = await this.prisma.schoolCardTap.findMany({
      where: { schoolId: actor.schoolId, result: 'UNKNOWN', uid: { not: null }, tappedAt: { gte: since } },
      orderBy: { tappedAt: 'desc' },
      take: RECENT_UNKNOWN_SCAN,
      select: { uid: true, tappedAt: true },
    });
    const byUid = new Map<string, { uid: string; lastTappedAt: Date; taps: number }>();
    for (const tap of taps) {
      if (!tap.uid) continue;
      const seen = byUid.get(tap.uid);
      if (seen) seen.taps += 1;
      else byUid.set(tap.uid, { uid: tap.uid, lastTappedAt: tap.tappedAt, taps: 1 });
    }
    // Keyin biriktirilganlari (o'quvchi yoki xodimga, istalgan bayt tartibida) ro'yxatdan chiqadi.
    const candidates = [...byUid.keys()].flatMap(uidVariants);
    const [students, staff] = await Promise.all([
      this.prisma.schoolCard.findMany({ where: { schoolId: actor.schoolId, uid: { in: candidates } }, select: { uid: true } }),
      this.prisma.schoolStaffCard.findMany({ where: { schoolId: actor.schoolId, uid: { in: candidates } }, select: { uid: true } }),
    ]);
    const bound = new Set([...students, ...staff].map((c) => c.uid));
    const items = [...byUid.values()]
      .filter((entry) => !uidVariants(entry.uid).some((uid) => bound.has(uid)))
      .slice(0, RECENT_UNKNOWN_LIMIT)
      .map((entry) => ({ uid: entry.uid, lastTappedAt: entry.lastTappedAt.toISOString(), taps: entry.taps }));
    return { items };
  }

  /** Kartani xodimga berish: xodimning faol kartasi «almashtirildi» deb bloklanadi. */
  async assign(actor: SchoolActor, input: unknown) {
    assertCan(actor, 'staffTime.manage');
    const data = parseOrThrow(staffCardAssignSchema, input);
    const identity = await this.keys.identify(actor.schoolId, data);
    if (!identity) throw cardConflict('CARD_CODE_INVALID', 'Card code failed verification');
    const staff = await this.prisma.schoolStaff.findFirst({ where: { id: data.staffId, schoolId: actor.schoolId, active: true }, select: staffCardOwnerSelect });
    if (!staff) throw notFound(data.staffId);
    return this.issue(actor, staff, identity);
  }

  /**
   * Kartani berish (oddiy biriktirish va partiyadan bog'lash uchun umumiy): chip band bo'lsa — rad; xodimning
   * faol kartasi «almashtirildi» deb bloklanadi. Xodimga bosmaxona uchun raqam ajratilgan bo'lsa — o'sha raqam
   * ishlatiladi (chop etilgan karta aynan shu) va partiya yozuvi o'chiriladi.
   */
  async issue(actor: SchoolActor, staff: { id: string; fullName: string }, identity: CardIdentity, reservationId?: string) {
    const now = this.clock.now();
    const { card, replaced } = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`school-card:${actor.schoolId}`}, 0))`;
      await assertChipFree(tx, actor.schoolId, identity.uid);
      const reservation = await tx.schoolStaffCardReservation.findFirst({
        where: { schoolId: actor.schoolId, staffId: staff.id, ...(reservationId && { id: reservationId }) },
      });
      if (reservationId && !reservation) throw notFound(reservationId);
      if (reservation) await tx.schoolStaffCardReservation.delete({ where: { id: reservation.id } });
      const number = reservation?.number ?? (await freshCardNumbers(tx, 1))[0];
      const previous = await tx.schoolStaffCard.findFirst({ where: { staffId: staff.id, status: 'ACTIVE' } });
      if (previous) {
        await tx.schoolStaffCard.update({ where: { id: previous.id }, data: { status: 'BLOCKED', blockedAt: now, blockedReason: REPLACED_REASON } });
      }
      const created = await tx.schoolStaffCard.create({
        data: { schoolId: actor.schoolId, staffId: staff.id, uid: identity.uid, kind: identity.kind, number, lastCounter: identity.counter, issuedAt: now },
        include,
      });
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: 'staffCard.assign',
          summary: `Xodim kartasi ${number} biriktirildi: ${staff.fullName}${previous ? ` (eski ${previous.number} bloklandi)` : ''}`,
          entityId: created.id,
          params: { number, name: staff.fullName, ...(previous && { replaced: previous.number }) },
        },
        tx,
      );
      return { card: created, replaced: previous?.number ?? null };
    });
    return { ...toStaffCardView(card), replacedNumber: replaced };
  }

  async block(actor: SchoolActor, id: string, input: unknown) {
    assertCan(actor, 'staffTime.manage');
    const { reason, note } = parseOrThrow(cardBlockSchema, input);
    const card = await this.find(actor, id);
    if (card.status !== 'ACTIVE') return toStaffCardView(card);
    const status: SchoolCardStatus = reason;
    return this.change(actor, card, { status, blockedAt: this.clock.now(), blockedReason: note || reason }, 'staffCard.block', {
      summary: `Xodim kartasi ${card.number} ${reason === 'LOST' ? "yo'qolgan deb bloklandi" : 'bloklandi'}: ${card.staff.fullName}`,
      reason,
    });
  }

  /**
   * Topilgan kartani qayta faollashtirish — xodimda boshqa faol karta bo'lmasa. Biriktirish bilan bitta qulf
   * ostida: bir vaqtdagi «biriktirish + faollashtirish» xodimga ikkita faol karta qoldirmaydi.
   */
  async unblock(actor: SchoolActor, id: string) {
    assertCan(actor, 'staffTime.manage');
    const found = await this.find(actor, id);
    if (found.status === 'ACTIVE') return toStaffCardView(found);
    const saved = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`school-card:${actor.schoolId}`}, 0))`;
      const card = await tx.schoolStaffCard.findFirstOrThrow({ where: { id, schoolId: actor.schoolId }, include });
      if (card.status === 'ACTIVE') return card;
      const active = await tx.schoolStaffCard.count({ where: { staffId: card.staffId, status: 'ACTIVE' } });
      if (active > 0) throw cardConflict('CARD_STAFF_HAS_ACTIVE', 'Staff member already has an active card');
      const updated = await tx.schoolStaffCard.update({ where: { id: card.id }, data: { status: 'ACTIVE', blockedAt: null, blockedReason: null }, include });
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: 'staffCard.unblock',
          summary: `Xodim kartasi ${card.number} qayta faollashtirildi: ${card.staff.fullName}`,
          entityId: card.id,
          params: { number: card.number, name: card.staff.fullName },
        },
        tx,
      );
      return updated;
    });
    return toStaffCardView(saved);
  }

  /** Xato biriktirilgan kartani o'chirish (tegishlar jurnalda qoladi). */
  async remove(actor: SchoolActor, id: string): Promise<void> {
    assertCan(actor, 'staffTime.manage');
    const card = await this.find(actor, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.schoolStaffCard.delete({ where: { id: card.id } });
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: 'staffCard.remove',
          summary: `Xodim kartasi ${card.number} o'chirildi: ${card.staff.fullName}`,
          entityId: card.id,
          params: { number: card.number, name: card.staff.fullName },
        },
        tx,
      );
    });
  }

  private async change(
    actor: SchoolActor,
    card: StaffCardWithOwner,
    data: Prisma.SchoolStaffCardUpdateInput,
    action: string,
    extra: { summary: string; reason?: string },
  ) {
    const saved = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.schoolStaffCard.update({ where: { id: card.id }, data, include });
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action,
          summary: extra.summary,
          entityId: card.id,
          params: { number: card.number, name: card.staff.fullName, ...(extra.reason && { reason: extra.reason }) },
        },
        tx,
      );
      return updated;
    });
    return toStaffCardView(saved);
  }

  private async find(actor: SchoolActor, id: string): Promise<StaffCardWithOwner> {
    const card = await this.prisma.schoolStaffCard.findFirst({ where: { id, schoolId: actor.schoolId }, include });
    if (!card) throw notFound(id);
    return card;
  }
}
