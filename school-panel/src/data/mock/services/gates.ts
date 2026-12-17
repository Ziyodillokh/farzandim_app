import type { GateDeviceState, GateDeviceView, GatePairing } from '@/data/contracts';
import { GATE_DEVICE_LIMIT, GATE_ONLINE_WINDOW_MS, GATE_PAIR_CODE_TTL_MS, ServiceError } from '@/data/contracts';
import { gateNameSchema, type GateNameInput } from '@/data/schemas/gates';
import { parseOrThrow } from '@/data/schemas/validate';
import { clockNow } from '../clock';
import { type Actor, assertCan, currentActor, latency, newId, writeAudit } from '../context';
import { getTables, transact } from '../db';
import type { MockGateDevice, Tables } from '../tables';

/**
 * «Parvoz Gate» kirish nuqtasi qurilmalari (demo): backend `school/gate` bilan bir xil qoidalar — `gates.manage` (direktor
 * va administrator), nom 1–60 belgi, maktabda ko'pi bilan 10 ta qurilma, topilmasa 404. Demo'da yangi qurilma ulanmaydi —
 * kod bilan «Ulanish kutilmoqda» holatida qoladi.
 */

/** Agent shu oraliqda aloqa beradi (demo qurilmasi uchun taqlid). */
const HEARTBEAT_MS = 60_000;
/** Demo qurilmasi o'qigichlaridagi oxirgi tegish — hozirdan shuncha oldin (1-, 2-o'qigich). */
const DEMO_TAP_AGO_MS: readonly number[] = [4 * 60_000, 9 * 60_000];
/** Ulash kodi belgilari: adashtiriladigan 0/O va 1/I yo'q. */
const PAIR_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PAIR_CODE_PART = 4;

/** PENDING — hali ulanmagan; ONLINE — oxirgi aloqa 180 s ichida; aks holda OFFLINE (backend bilan bir xil). */
export function gateDeviceState(device: Pick<MockGateDevice, 'pairedAt' | 'lastSeenAt'>, now: Date): GateDeviceState {
  if (!device.pairedAt) return 'PENDING';
  if (!device.lastSeenAt) return 'OFFLINE';
  return now.getTime() - Date.parse(device.lastSeenAt) <= GATE_ONLINE_WINDOW_MS ? 'ONLINE' : 'OFFLINE';
}

/** «K7MQ-2XPA» ko'rinishidagi bir martalik kod. */
function generatePairCode(): string {
  const part = () =>
    Array.from({ length: PAIR_CODE_PART }, () => PAIR_CODE_ALPHABET.charAt(Math.floor(Math.random() * PAIR_CODE_ALPHABET.length))).join('');
  return `${part()}-${part()}`;
}

/** Demo qurilmasi: oxirgi aloqa — joriy daqiqa boshida, tegishlar — bir necha daqiqa oldin (demo soati bo'yicha). */
function withDemoActivity(device: MockGateDevice, now: Date): MockGateDevice {
  if (!device.simulated) return device;
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const readers = device.readers.map((r, i) => ({ ...r, lastTapAt: ago(DEMO_TAP_AGO_MS[i % DEMO_TAP_AGO_MS.length]) }));
  const latestTap = Math.min(...readers.map((_, i) => DEMO_TAP_AGO_MS[i % DEMO_TAP_AGO_MS.length]));
  return {
    ...device,
    lastSeenAt: new Date(Math.floor(now.getTime() / HEARTBEAT_MS) * HEARTBEAT_MS).toISOString(),
    lastTapAt: readers.length > 0 ? ago(latestTap) : device.lastTapAt,
    readers,
  };
}

function toView(device: MockGateDevice, now: Date): GateDeviceView {
  const d = withDemoActivity(device, now);
  const codeValid = d.pairCodeExpiresAt !== null && Date.parse(d.pairCodeExpiresAt) > now.getTime();
  return {
    id: d.id,
    name: d.name,
    state: gateDeviceState(d, now),
    pairedAt: d.pairedAt,
    pairCodeExpiresAt: codeValid ? d.pairCodeExpiresAt : null,
    lastSeenAt: d.lastSeenAt,
    lastTapAt: d.lastTapAt,
    hostname: d.hostname,
    version: d.version,
    queueSize: d.queueSize,
    clockSynced: d.clockSynced,
    readers: d.readers.map((r) => ({ ...r })),
    createdAt: d.createdAt,
    createdByName: d.createdByName,
  };
}

function findDevice(t: Tables, id: string): MockGateDevice {
  const device = t.gateDevices.find((d) => d.id === id);
  if (!device) throw new ServiceError('NOT_FOUND', 'gate');
  return device;
}

/** Qurilma yozuvini almashtiradi (asl obyekt o'zgarmaydi). */
function replaceDevice(t: Tables, next: MockGateDevice): void {
  t.gateDevices = t.gateDevices.map((d) => (d.id === next.id ? next : d));
}

/** Yangi kod: avvalgi ishlatilmagan kod bekor bo'ladi; ulangan qurilma eski kaliti bilan yangi ulanishgacha ishlayveradi. */
function issuePairing(t: Tables, device: MockGateDevice, now: Date): GatePairing {
  const pairCodeExpiresAt = new Date(now.getTime() + GATE_PAIR_CODE_TTL_MS).toISOString();
  const next = { ...device, pairCodeExpiresAt };
  replaceDevice(t, next);
  return { device: toView(next, now), pairCode: generatePairCode(), pairCodeExpiresAt };
}

/** Audit backend bilan bir xil: modul ATTENDANCE, parametr faqat `{name}`. */
function audit(t: Tables, actor: Actor, action: string, summary: string, device: MockGateDevice): void {
  writeAudit(t, actor, 'ATTENDANCE', action, summary, device.id, null, null, { name: device.name });
}

const byCreated = (a: MockGateDevice, b: MockGateDevice) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id);

export const gatesService = {
  async list(): Promise<GateDeviceView[]> {
    await latency();
    assertCan(currentActor(), 'gates.manage');
    const now = clockNow();
    return [...getTables().gateDevices].sort(byCreated).map((d) => toView(d, now));
  },

  /** Yangi qurilma: «Ulanish kutilmoqda» holatida, 30 daqiqalik bir martalik kod bilan. */
  async create(input: GateNameInput): Promise<GatePairing> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'gates.manage');
    const { name } = parseOrThrow(gateNameSchema, input);
    return transact((t) => {
      if (t.gateDevices.length >= GATE_DEVICE_LIMIT) throw new ServiceError('CONFLICT', 'gate device limit', 'GATE_LIMIT');
      const now = clockNow();
      const device: MockGateDevice = {
        id: newId('gate'),
        name,
        pairedAt: null,
        pairCodeExpiresAt: null,
        lastSeenAt: null,
        lastTapAt: null,
        hostname: null,
        version: null,
        queueSize: 0,
        clockSynced: null,
        readers: [],
        createdAt: now.toISOString(),
        createdByName: actor.name,
      };
      t.gateDevices = [...t.gateDevices, device];
      audit(t, actor, 'gate.create', `Kirish nuqtasi qurilmasi qo'shildi: ${name}`, device);
      return issuePairing(t, device, now);
    });
  },

  /** Yangi ulash kodi (qayta o'rnatish yoki muddati o'tgan kod o'rniga). */
  async newPairCode(id: string): Promise<GatePairing> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'gates.manage');
    return transact((t) => {
      const device = findDevice(t, id);
      audit(t, actor, 'gate.pairCode', `Kirish nuqtasi qurilmasiga yangi ulash kodi berildi: ${device.name}`, device);
      return issuePairing(t, device, clockNow());
    });
  },

  async rename(id: string, input: GateNameInput): Promise<GateDeviceView> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'gates.manage');
    const { name } = parseOrThrow(gateNameSchema, input);
    return transact((t) => {
      const device = findDevice(t, id);
      const now = clockNow();
      if (device.name === name) return toView(device, now);
      const next = { ...device, name };
      replaceDevice(t, next);
      audit(t, actor, 'gate.rename', `Kirish nuqtasi qurilmasi qayta nomlandi: ${device.name} → ${name}`, next);
      return toView(next, now);
    });
  },

  /** O'chirish: qurilma kaliti darhol bekor qilinadi — tegishlar endi qabul qilinmaydi. */
  async remove(id: string): Promise<void> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'gates.manage');
    transact((t) => {
      const device = findDevice(t, id);
      t.gateDevices = t.gateDevices.filter((d) => d.id !== device.id);
      audit(t, actor, 'gate.revoke', `Kirish nuqtasi qurilmasi o'chirildi: ${device.name}`, device);
    });
  },
};
