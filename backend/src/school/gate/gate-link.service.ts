// «Parvoz Gate» qurilmasining o'zi: ulash kodi → doimiy kalit, kalit tekshiruvi, tegish va yurak urishi.
// Tegish kiosk bilan bir xil qoidada yoziladi (`CardTapService`); qurilmaga shaxsiy ma'lumot (ism, rasm) qaytmaydi.

import { Injectable, Logger } from '@nestjs/common';
import { Prisma, SchoolCardTapResult } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { AttendanceClock } from '../attendance/attendance-time';
import { CardTapService } from '../attendance/card-tap.service';
import { SchoolAuditService } from '../common/school-audit.service';
import { SchoolCryptoService } from '../common/school-crypto.service';
import { parseOrThrow } from '../common/school-zod';
import {
  deviceTokenHash,
  gateKioskId,
  generateDeviceToken,
  HEARTBEAT_SECONDS,
  isDeviceTokenShape,
  normalizePairCode,
  pairCodeMacInput,
} from './gate-codes';
import { gateCodeInvalid, gateSchoolSuspended, gateTokenInvalid } from './gate-errors';
import { gateHeartbeatSchema, gatePairSchema, gateTapSchema } from './gate.schemas';
import { toGateStatus } from './gate.views';

/** Guard tekshirgan qurilma (so'rovga biriktiriladi). */
export interface GateDeviceAuth {
  id: string;
  schoolId: string;
  ownerStaffId: string;
  name: string;
}

export interface GatePairResult {
  deviceId: string;
  /** Faqat shu javobda — qurilma uni o'zida saqlaydi. */
  token: string;
  deviceName: string;
  schoolName: string;
  heartbeatSeconds: number;
}

/** Qurilma ovoz / chiroq bilan ko'rsatishi uchun yetarli; ism va rasm yo'q. */
export interface GateTapResult {
  result: SchoolCardTapResult;
  time: string;
  suspicious: boolean;
  status: string | null;
  holder: 'STUDENT' | 'STAFF' | null;
}

export interface GateHeartbeatResult {
  /** Server vaqti (ISO, millisekund bilan) — qurilma soatini shu bo'yicha tekislaydi. */
  serverTime: string;
  deviceName: string;
  heartbeatSeconds: number;
}

const BEARER = /^Bearer\s+(\S+)$/i;

@Injectable()
export class GateLinkService {
  private readonly logger = new Logger(GateLinkService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: SchoolCryptoService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
    private readonly cards: CardTapService,
  ) {}

  /** Ulash: kod bir martalik — parallel ikki so'rovdan faqat bittasi kalit oladi. */
  async pair(input: unknown, ip: string | undefined): Promise<GatePairResult> {
    const data = parseOrThrow(gatePairSchema, input);
    const code = normalizePairCode(data.code);
    if (!code) throw this.rejectPair(ip);
    const now = this.clock.now();
    const pairCodeHash = this.crypto.mac(pairCodeMacInput(code));
    const device = await this.prisma.schoolGateDevice.findUnique({
      where: { pairCodeHash },
      include: { school: { select: { name: true, status: true } } },
    });
    if (!device || device.revokedAt || !device.pairCodeExpiresAt || device.pairCodeExpiresAt <= now) throw this.rejectPair(ip);
    if (device.school.status !== 'ACTIVE') throw gateSchoolSuspended();

    const token = generateDeviceToken();
    const { count } = await this.prisma.schoolGateDevice.updateMany({
      where: { id: device.id, pairCodeHash, revokedAt: null },
      data: {
        tokenHash: deviceTokenHash(token),
        pairCodeHash: null,
        pairCodeExpiresAt: null,
        pairedAt: now,
        lastSeenAt: now,
        lastIp: ip ?? null,
        hostname: data.hostname || null,
        version: data.version || null,
        status: Prisma.JsonNull,
      },
    });
    if (count === 0) throw this.rejectPair(ip);
    await this.audit.writeExternal(device.schoolId, `Parvoz Gate: ${device.name}`, {
      module: 'ATTENDANCE',
      action: 'gate.pair',
      summary: `Kirish nuqtasi qurilmasi ulandi: ${device.name}`,
      entityId: device.id,
      params: { name: device.name },
    });
    return { deviceId: device.id, token, deviceName: device.name, schoolName: device.school.name, heartbeatSeconds: HEARTBEAT_SECONDS };
  }

  /** `Authorization: Bearer pgk_…` → qurilma. O'chirilgan yoki noma'lum — 401; maktab to'xtatilgan — 403. */
  /** Noto'g'ri, eskirgan yoki ishlatilgan kod: tanlab topish urinishlari izsiz qolmasin (kodning o'zi yozilmaydi). */
  private rejectPair(ip: string | undefined) {
    this.logger.warn(`Parvoz Gate: noto'g'ri yoki eskirgan ulash kodi (ip ${ip ?? '?'})`);
    return gateCodeInvalid();
  }

  async authenticate(authorization: string | undefined): Promise<GateDeviceAuth> {
    const token = BEARER.exec(authorization?.trim() ?? '')?.[1] ?? '';
    if (!isDeviceTokenShape(token)) throw gateTokenInvalid();
    const device = await this.prisma.schoolGateDevice.findUnique({
      where: { tokenHash: deviceTokenHash(token) },
      select: { id: true, schoolId: true, ownerStaffId: true, name: true, revokedAt: true, school: { select: { status: true } } },
    });
    if (!device || device.revokedAt) throw gateTokenInvalid();
    if (device.school.status !== 'ACTIVE') throw gateSchoolSuspended();
    return { id: device.id, schoolId: device.schoolId, ownerStaffId: device.ownerStaffId, name: device.name };
  }

  /** Tegish — mas'ul xodim nomidan, o'qigich bo'yicha alohida kiosk belgisi bilan. */
  async tap(device: GateDeviceAuth, input: unknown): Promise<GateTapResult> {
    const data = parseOrThrow(gateTapSchema, input);
    const view = await this.cards.tapFromGate(
      { schoolId: device.schoolId, staffId: device.ownerStaffId, kioskId: gateKioskId(device.id, data.reader) },
      { uid: data.uid, tappedAt: data.tappedAt },
    );
    const now = this.clock.now();
    const tappedAt = data.tappedAt ? new Date(Math.min(new Date(data.tappedAt).getTime(), now.getTime())) : now;
    await this.prisma.schoolGateDevice.update({ where: { id: device.id }, data: { lastSeenAt: now, lastTapAt: tappedAt } });
    return {
      result: view.result,
      time: view.time,
      suspicious: view.suspicious,
      status: view.status,
      holder: view.student ? 'STUDENT' : view.staff ? 'STAFF' : null,
    };
  }

  async heartbeat(device: GateDeviceAuth, input: unknown, ip: string | undefined): Promise<GateHeartbeatResult> {
    const beat = parseOrThrow(gateHeartbeatSchema, input ?? {});
    const now = this.clock.now();
    await this.prisma.schoolGateDevice.update({
      where: { id: device.id },
      data: {
        lastSeenAt: now,
        lastIp: ip ?? null,
        ...(beat.hostname && { hostname: beat.hostname }),
        ...(beat.version && { version: beat.version }),
        status: toGateStatus(beat) as unknown as Prisma.InputJsonValue,
      },
    });
    return { serverTime: now.toISOString(), deviceName: device.name, heartbeatSeconds: HEARTBEAT_SECONDS };
  }
}
