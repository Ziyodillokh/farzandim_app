import { beforeEach, describe, expect, it } from 'vitest';

import { GATE_DEVICE_LIMIT, GATE_PAIR_CODE_TTL_MS, type RoleKey } from '@/data/contracts';
import { clockNow } from '../clock';
import { createFreshSnapshot, getTables, migrate, transact } from '../db';
import { gateDeviceState, gatesService } from '../services/gates';
import { freshDb, loginAs } from './helpers';

/** Bir martalik kod: 4+4 belgi, adashtiriladigan 0/O va 1/I yo'q. */
const PAIR_CODE = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
const MINUTE = 60_000;

const lastAudit = () => getTables().audit.at(-1);
const msUntil = (iso: string) => Date.parse(iso) - clockNow().getTime();

describe('Parvoz Gate qurilmalari (demo)', () => {
  beforeEach(() => {
    freshDb();
    loginAs('DIRECTOR');
  });

  it("seed: «Asosiy kirish» onlayn, 2 ta o'qigich, oxirgi tegish bir necha daqiqa oldin, versiya 1.0.0", async () => {
    const devices = await gatesService.list();
    expect(devices).toHaveLength(1);
    const [device] = devices;
    expect(device).toMatchObject({ name: 'Asosiy kirish', state: 'ONLINE', version: '1.0.0', queueSize: 0, clockSynced: true, pairCodeExpiresAt: null });
    expect(device?.pairedAt).not.toBeNull();
    expect(device?.readers.map((r) => [r.label, r.connected])).toEqual([
      ["1-o'qigich", true],
      ["2-o'qigich", true],
    ]);
    const tapAgo = -msUntil(device?.lastTapAt ?? '');
    expect(tapAgo).toBeGreaterThan(0);
    expect(tapAgo).toBeLessThan(15 * MINUTE);
    expect(device?.readers.every((r) => r.lastTapAt !== null)).toBe(true);
  });

  it("qo'shish: «Ulanish kutilmoqda», 30 daqiqalik kod; ro'yxat yaratilish tartibida; audit gate.create", async () => {
    const pairing = await gatesService.create({ name: '  2-kirish  ' });
    expect(pairing.pairCode).toMatch(PAIR_CODE);
    expect(msUntil(pairing.pairCodeExpiresAt)).toBeGreaterThan(GATE_PAIR_CODE_TTL_MS - MINUTE);
    expect(msUntil(pairing.pairCodeExpiresAt)).toBeLessThanOrEqual(GATE_PAIR_CODE_TTL_MS);
    expect(pairing.device).toMatchObject({
      name: '2-kirish',
      state: 'PENDING',
      pairedAt: null,
      lastSeenAt: null,
      pairCodeExpiresAt: pairing.pairCodeExpiresAt,
      readers: [],
      queueSize: 0,
      createdByName: 'Yusupova Nodira Azimovna',
    });

    const devices = await gatesService.list();
    expect(devices.map((d) => [d.name, d.state])).toEqual([
      ['Asosiy kirish', 'ONLINE'],
      ['2-kirish', 'PENDING'],
    ]);
    expect(lastAudit()).toMatchObject({ module: 'ATTENDANCE', action: 'gate.create', entityId: pairing.device.id, params: { name: '2-kirish' } });
  });

  it("nom: bo'sh va 60 belgidan uzun — VALIDATION; topilmagan qurilma — NOT_FOUND", async () => {
    await expect(gatesService.create({ name: '   ' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(gatesService.create({ name: 'x'.repeat(61) })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(gatesService.create({ name: 'x'.repeat(60) })).resolves.toMatchObject({ device: { name: 'x'.repeat(60) } });
    await expect(gatesService.rename('gate-yoq', { name: 'A' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(gatesService.newPairCode('gate-yoq')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(gatesService.remove('gate-yoq')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it("nomini o'zgartirish: yangi nom saqlanadi va audit gate.rename ({name}); o'sha nom — audit yozilmaydi", async () => {
    const renamed = await gatesService.rename('gate-main', { name: 'Shimoliy eshik' });
    expect(renamed).toMatchObject({ id: 'gate-main', name: 'Shimoliy eshik', state: 'ONLINE' });
    expect(lastAudit()).toMatchObject({ module: 'ATTENDANCE', action: 'gate.rename', params: { name: 'Shimoliy eshik' } });

    const audits = getTables().audit.length;
    await gatesService.rename('gate-main', { name: ' Shimoliy eshik ' });
    expect(getTables().audit).toHaveLength(audits);
    expect((await gatesService.list())[0]?.name).toBe('Shimoliy eshik');
  });

  it('yangi ulash kodi: ulangan qurilma onlayn qoladi (eski kalit ishlayveradi), kod 30 daqiqa; audit gate.pairCode', async () => {
    const first = await gatesService.newPairCode('gate-main');
    expect(first.pairCode).toMatch(PAIR_CODE);
    expect(first.device).toMatchObject({ id: 'gate-main', state: 'ONLINE', pairCodeExpiresAt: first.pairCodeExpiresAt });
    expect(msUntil(first.pairCodeExpiresAt)).toBeGreaterThan(GATE_PAIR_CODE_TTL_MS - MINUTE);
    expect(lastAudit()).toMatchObject({ module: 'ATTENDANCE', action: 'gate.pairCode', params: { name: 'Asosiy kirish' } });

    const pending = await gatesService.create({ name: 'Zal' });
    const again = await gatesService.newPairCode(pending.device.id);
    expect(again.pairCode).not.toBe(pending.pairCode);
    expect(again.device.state).toBe('PENDING');
  });

  it("muddati o'tgan kod ro'yxatda ko'rinmaydi (pairCodeExpiresAt: null)", async () => {
    const { device } = await gatesService.create({ name: 'Zal' });
    const past = new Date(clockNow().getTime() - MINUTE).toISOString();
    transact((t) => {
      t.gateDevices = t.gateDevices.map((d) => (d.id === device.id ? { ...d, pairCodeExpiresAt: past } : d));
    });
    const view = (await gatesService.list()).find((d) => d.id === device.id);
    expect(view).toMatchObject({ state: 'PENDING', pairCodeExpiresAt: null });
  });

  it("o'chirish: ro'yxatdan yo'qoladi, audit gate.revoke; qayta o'chirish — NOT_FOUND", async () => {
    const { device } = await gatesService.create({ name: 'Zal' });
    await gatesService.remove(device.id);
    expect((await gatesService.list()).map((d) => d.id)).toEqual(['gate-main']);
    expect(lastAudit()).toMatchObject({ module: 'ATTENDANCE', action: 'gate.revoke', entityId: device.id, params: { name: 'Zal' } });
    await expect(gatesService.remove(device.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it("chegara: maktabda 10 ta qurilma — 11-si CONFLICT (GATE_LIMIT); bittasi o'chirilsa yana qo'shiladi", async () => {
    for (let i = 2; i <= GATE_DEVICE_LIMIT; i += 1) await gatesService.create({ name: `${i}-kirish` });
    expect(await gatesService.list()).toHaveLength(GATE_DEVICE_LIMIT);
    await expect(gatesService.create({ name: 'Ortiqcha' })).rejects.toMatchObject({ code: 'CONFLICT', detail: 'GATE_LIMIT' });
    expect(await gatesService.list()).toHaveLength(GATE_DEVICE_LIMIT);

    await gatesService.remove('gate-main');
    await expect(gatesService.create({ name: 'Yangi' })).resolves.toMatchObject({ device: { state: 'PENDING' } });
  });

  it("ruxsat: administrator boshqaradi; navbatchi, o'qituvchi va boshqa rollar — FORBIDDEN", async () => {
    loginAs('ADMIN');
    await expect(gatesService.list()).resolves.toHaveLength(1);
    await expect(gatesService.create({ name: 'Admin qurilmasi' })).resolves.toMatchObject({ device: { createdByName: expect.any(String) } });

    const denied: RoleKey[] = ['DUTY', 'TEACHER', 'HOMEROOM', 'PSYCHOLOGIST', 'ACCOUNTANT', 'ACADEMIC_DEPUTY'];
    for (const role of denied) {
      loginAs(role);
      await expect(gatesService.list(), role).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(gatesService.create({ name: 'X' }), role).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(gatesService.newPairCode('gate-main'), role).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(gatesService.rename('gate-main', { name: 'X' }), role).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(gatesService.remove('gate-main'), role).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    expect(getTables().gateDevices.map((d) => d.name)).toEqual(['Asosiy kirish', 'Admin qurilmasi']);
  });
});

describe('gateDeviceState (backend bilan bir xil)', () => {
  const now = new Date('2026-10-12T10:00:00Z');
  const seen = (ms: number) => new Date(now.getTime() - ms).toISOString();

  it("PENDING — ulanmagan; ONLINE — 180 s ichida aloqa; aks holda OFFLINE", () => {
    expect(gateDeviceState({ pairedAt: null, lastSeenAt: null }, now)).toBe('PENDING');
    expect(gateDeviceState({ pairedAt: seen(86_400_000), lastSeenAt: seen(1_000) }, now)).toBe('ONLINE');
    expect(gateDeviceState({ pairedAt: seen(86_400_000), lastSeenAt: seen(180_000) }, now)).toBe('ONLINE');
    expect(gateDeviceState({ pairedAt: seen(86_400_000), lastSeenAt: seen(180_001) }, now)).toBe('OFFLINE');
    expect(gateDeviceState({ pairedAt: seen(86_400_000), lastSeenAt: null }, now)).toBe('OFFLINE');
  });
});

describe('demo bazasi migratsiyasi: Parvoz Gate', () => {
  it("avvalgi bazaga demo qurilma qo'shiladi; mavjud ro'yxat o'zgarmaydi", () => {
    const fresh = createFreshSnapshot(new Date(2026, 9, 14, 10));
    const { gateDevices, ...rest } = fresh.tables;
    const migrated = migrate({ ...fresh, tables: rest as typeof fresh.tables });
    expect(migrated.tables.gateDevices).toEqual(gateDevices);

    const empty = migrate({ ...fresh, tables: { ...fresh.tables, gateDevices: [] } });
    expect(empty.tables.gateDevices).toEqual([]);
  });
});
