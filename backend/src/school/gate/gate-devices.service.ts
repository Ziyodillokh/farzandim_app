// «Kirish nuqtalari» (panel, `gates.manage` — direktor, admin): qurilma qo'shish, ulash kodi, nomlash, o'chirish.
// Ulash kodi bazada faqat HMAC ko'rinishida, ekranda bir marta ko'rsatiladi (30 daqiqa, bir martalik).

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AttendanceClock } from '../attendance/attendance-time';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { SchoolCryptoService } from '../common/school-crypto.service';
import { notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { formatPairCode, generatePairCode, MAX_GATE_DEVICES, PAIR_CODE_TTL_MS, pairCodeMacInput } from './gate-codes';
import { gateLimit } from './gate-errors';
import { gateNameSchema } from './gate.schemas';
import { gateDeviceInclude, GateDeviceRow, GateDeviceView, toGateDeviceView } from './gate.views';

export interface GatePairCodeView {
  device: GateDeviceView;
  /** `ABCD-EFGH` — faqat shu javobda; keyin hech qayerda ko'rinmaydi. */
  pairCode: string;
  pairCodeExpiresAt: string;
}

@Injectable()
export class GateDevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: SchoolCryptoService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
  ) {}

  async list(actor: SchoolActor): Promise<{ items: GateDeviceView[] }> {
    assertCan(actor, 'gates.manage');
    const rows = await this.prisma.schoolGateDevice.findMany({
      where: { schoolId: actor.schoolId, revokedAt: null },
      include: gateDeviceInclude,
      orderBy: { createdAt: 'asc' },
    });
    const now = this.clock.now();
    return { items: rows.map((row) => toGateDeviceView(row, now)) };
  }

  /** Yangi qurilma + ulash kodi. Chegara (10 ta) maktab bo'yicha qulf ostida tekshiriladi. */
  async create(actor: SchoolActor, input: unknown): Promise<GatePairCodeView> {
    assertCan(actor, 'gates.manage');
    const { name } = parseOrThrow(gateNameSchema, input);
    const now = this.clock.now();
    const code = generatePairCode();
    const device = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`school-gate:${actor.schoolId}`}, 0))`;
      const count = await tx.schoolGateDevice.count({ where: { schoolId: actor.schoolId, revokedAt: null } });
      if (count >= MAX_GATE_DEVICES) throw gateLimit();
      const created = await tx.schoolGateDevice.create({
        data: { schoolId: actor.schoolId, name, ownerStaffId: actor.staffId, ...this.codeFields(code, now) },
        include: gateDeviceInclude,
      });
      await this.audit.write(actor, this.entry('gate.create', `Kirish nuqtasi qurilmasi qo'shildi: ${name}`, created), tx);
      return created;
    });
    return this.withCode(device, code, now);
  }

  /** Yangi ulash kodi (qurilma almashtirilganda yoki kod muddati o'tganda). Mas'ul — kodni olgan xodim. */
  async newPairCode(actor: SchoolActor, id: string): Promise<GatePairCodeView> {
    assertCan(actor, 'gates.manage');
    const device = await this.find(actor, id);
    const now = this.clock.now();
    const code = generatePairCode();
    const updated = await this.prisma.schoolGateDevice.update({
      where: { id: device.id },
      data: { ...this.codeFields(code, now), ownerStaffId: actor.staffId },
      include: gateDeviceInclude,
    });
    await this.audit.write(actor, this.entry('gate.pairCode', `Kirish nuqtasi uchun yangi ulash kodi: ${device.name}`, device));
    return this.withCode(updated, code, now);
  }

  async rename(actor: SchoolActor, id: string, input: unknown): Promise<{ device: GateDeviceView }> {
    assertCan(actor, 'gates.manage');
    const device = await this.find(actor, id);
    const { name } = parseOrThrow(gateNameSchema, input);
    const updated = await this.prisma.schoolGateDevice.update({ where: { id: device.id }, data: { name }, include: gateDeviceInclude });
    await this.audit.write(actor, {
      ...this.entry('gate.rename', `Kirish nuqtasi qayta nomlandi: ${device.name} → ${name}`, updated),
      before: { name: device.name },
      after: { name },
    });
    return { device: toGateDeviceView(updated, this.clock.now()) };
  }

  /** O'chirish: kalit va kod darhol bekor (qurilma keyingi so'rovda 401 oladi); yozuv tarix uchun qoladi. */
  async revoke(actor: SchoolActor, id: string): Promise<{ ok: true }> {
    assertCan(actor, 'gates.manage');
    const device = await this.find(actor, id);
    await this.prisma.schoolGateDevice.update({
      where: { id: device.id },
      data: { revokedAt: this.clock.now(), tokenHash: null, pairCodeHash: null, pairCodeExpiresAt: null },
    });
    await this.audit.write(actor, this.entry('gate.revoke', `Kirish nuqtasi qurilmasi o'chirildi: ${device.name}`, device));
    return { ok: true };
  }

  private async find(actor: SchoolActor, id: string): Promise<GateDeviceRow> {
    const device = await this.prisma.schoolGateDevice.findFirst({
      where: { id, schoolId: actor.schoolId, revokedAt: null },
      include: gateDeviceInclude,
    });
    if (!device) throw notFound('gate');
    return device;
  }

  private codeFields(code: string, now: Date): Pick<Prisma.SchoolGateDeviceUncheckedCreateInput, 'pairCodeHash' | 'pairCodeExpiresAt'> {
    return { pairCodeHash: this.crypto.mac(pairCodeMacInput(code)), pairCodeExpiresAt: new Date(now.getTime() + PAIR_CODE_TTL_MS) };
  }

  private withCode(device: GateDeviceRow, code: string, now: Date): GatePairCodeView {
    return {
      device: toGateDeviceView(device, now),
      pairCode: formatPairCode(code),
      pairCodeExpiresAt: new Date(now.getTime() + PAIR_CODE_TTL_MS).toISOString(),
    };
  }

  private entry(action: string, summary: string, device: { id: string; name: string }) {
    return { module: 'ATTENDANCE' as const, action, summary, entityId: device.id, params: { name: device.name } };
  }
}
