// «Parvoz Gate» qurilmasining panel ko'rinishi (kalit va kod xeshlari, IP hech qachon chiqmaydi).

import { Prisma, SchoolGateDevice } from '@prisma/client';
import { GateState, gateState } from './gate-codes';
import type { GateHeartbeat } from './gate.schemas';

export interface GateReaderView {
  key: string;
  label: string;
  connected: boolean;
  lastTapAt: string | null;
}

export interface GateDeviceView {
  id: string;
  name: string;
  state: GateState;
  pairedAt: string | null;
  /** Faol (ishlatilmagan, muddati o'tmagan) ulash kodi bo'lsa — uning muddati. */
  pairCodeExpiresAt: string | null;
  lastSeenAt: string | null;
  lastTapAt: string | null;
  hostname: string | null;
  version: string | null;
  /** Qurilmada yuborilmay turgan tegishlar (internet yo'q paytda). */
  queueSize: number;
  /** Qurilma soati server bilan tekislanganmi; `null` — hali yurak urishi kelmagan (noma'lum). */
  clockSynced: boolean | null;
  readers: GateReaderView[];
  createdAt: string;
  /** Mas'ul xodim — qurilmani qo'shgan yoki oxirgi ulash kodini olgan; tegishlar shu xodim nomidan yoziladi. */
  createdByName: string;
}

export const gateDeviceInclude = { ownerStaff: { select: { fullName: true } } } as const;
export type GateDeviceRow = SchoolGateDevice & { ownerStaff: { fullName: string } };

/** Yurak urishidan saqlanadigan holat (`status` ustuni). */
export interface GateStatus {
  queueSize: number;
  clockSynced: boolean | null;
  uptimeSec: number;
  dropped: number;
  readers: GateReaderView[];
}

export function toGateStatus(beat: GateHeartbeat): GateStatus {
  return {
    queueSize: beat.queueSize ?? 0,
    clockSynced: beat.clockSynced ?? null,
    uptimeSec: beat.uptimeSec ?? 0,
    dropped: beat.dropped ?? 0,
    readers: (beat.readers ?? []).map((r) => ({
      key: r.key,
      label: r.label || r.key,
      connected: r.connected ?? true,
      lastTapAt: r.lastTapAt ?? null,
    })),
  };
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** Bazadagi JSON ehtiyotkorlik bilan o'qiladi (eski yoki buzuq qiymat ko'rinishni buzmasin). */
function readStatus(raw: Prisma.JsonValue | null): GateStatus {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const readers = Array.isArray(obj.readers) ? obj.readers : [];
  return {
    queueSize: typeof obj.queueSize === 'number' ? obj.queueSize : 0,
    clockSynced: typeof obj.clockSynced === 'boolean' ? obj.clockSynced : null,
    uptimeSec: typeof obj.uptimeSec === 'number' ? obj.uptimeSec : 0,
    dropped: typeof obj.dropped === 'number' ? obj.dropped : 0,
    readers: readers
      .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object' && typeof (r as { key?: unknown }).key === 'string')
      .map((r) => ({
        key: r.key as string,
        label: typeof r.label === 'string' && r.label ? r.label : (r.key as string),
        connected: r.connected !== false,
        lastTapAt: typeof r.lastTapAt === 'string' ? r.lastTapAt : null,
      })),
  };
}

export function toGateDeviceView(device: GateDeviceRow, now: Date): GateDeviceView {
  const status = readStatus(device.status);
  const codeActive = Boolean(device.pairCodeHash && device.pairCodeExpiresAt && device.pairCodeExpiresAt > now);
  return {
    id: device.id,
    name: device.name,
    state: gateState(device, now),
    pairedAt: iso(device.pairedAt),
    pairCodeExpiresAt: codeActive ? iso(device.pairCodeExpiresAt) : null,
    lastSeenAt: iso(device.lastSeenAt),
    lastTapAt: iso(device.lastTapAt),
    hostname: device.hostname,
    version: device.version,
    queueSize: status.queueSize,
    clockSynced: status.clockSynced,
    readers: status.readers,
    createdAt: device.createdAt.toISOString(),
    createdByName: device.ownerStaff.fullName,
  };
}
