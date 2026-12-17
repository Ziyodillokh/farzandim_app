// «Parvoz Gate» — kirish nuqtasi qurilmasi: panelda qo'shish va ulash kodi (bir martalik, 30 daqiqa), qurilma kaliti,
// tegish (kiosk qoidasi, o'qigich bo'yicha alohida «shubhali» belgisi, mas'ul xodim nomidan), yurak urishi, nomlash,
// qayta ulash, o'chirish, chegara, maktablararo ajratish va to'xtatilgan maktab.

import { resetDb } from './db';
import { at, DAY, seedWorld, Session, setNow, World } from './school-attendance-fixtures';
import { createTestApp, TestApp } from './test-app';

const UID_VALI = '04:a1:b2:c3:d4:e5:f6';
const UID_MALIKA = '04:11:22:33:44:55:66';
const UID_BEK = '04:77:88:99:aa:bb:cc';
const UID_TEACHER = '04:de:ad:be:ef:00:01';
const NOW = at(DAY, '07:52');

describe('Parvoz Gate', () => {
  let t: TestApp;
  let w: World;

  const devices = (s: Session, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url = '', payload?: object) =>
    t.app.inject({ method, url: `/api/school/gate/devices${url}`, headers: { authorization: `Bearer ${s.token}` }, ...(payload && { payload }) });
  const device = (path: 'pair' | 'tap' | 'heartbeat', payload: object, token?: string) =>
    t.app.inject({
      method: 'POST',
      url: `/api/school/gate/${path}`,
      headers: token === undefined ? {} : { authorization: `Bearer ${token}` },
      payload,
    });
  const assignCard = (studentId: string, uid: string) =>
    t.app.inject({ method: 'POST', url: '/api/school/cards', headers: { authorization: `Bearer ${w.director.token}` }, payload: { studentId, uid } });

  /** Panelda qo'shib, kod bilan ulash → qurilma kaliti. */
  async function pairedDevice(owner: Session, name = 'Asosiy kirish') {
    const created = await devices(owner, 'POST', '', { name });
    expect(created.statusCode).toBe(201);
    const paired = await device('pair', { code: created.json().pairCode, hostname: 'gate-pi', version: '1.0.0' });
    expect(paired.statusCode).toBe(200);
    return { id: created.json().device.id as string, token: paired.json().token as string };
  }

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    w = await seedWorld(t);
    setNow(t, NOW);
  });

  afterAll(() => t.close());

  it("qo'shish va ulash: kod bir martalik, kalit faqat qurilmada, panel holatni ko'radi", async () => {
    const created = await devices(w.director, 'POST', '', { name: '  Asosiy kirish  ' });
    expect(created.statusCode).toBe(201);
    const { device: view, pairCode, pairCodeExpiresAt } = created.json();
    expect(pairCode).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(pairCodeExpiresAt).toBe(new Date(NOW.getTime() + 30 * 60_000).toISOString());
    expect(view).toMatchObject({ name: 'Asosiy kirish', state: 'PENDING', pairedAt: null, pairCodeExpiresAt, readers: [], createdByName: expect.any(String) });

    expect((await device('pair', { code: 'ABCD-EFGH' })).json()).toMatchObject({ code: 'GATE_CODE_INVALID' });
    expect((await device('pair', { code: 'salom' })).statusCode).toBe(400);
    expect((await device('pair', {})).json().code).toBe('VALIDATION');

    const paired = await device('pair', { code: pairCode.replace('-', '').toLowerCase(), hostname: 'gate-pi', version: '1.0.0' });
    expect(paired.statusCode).toBe(200);
    expect(paired.json()).toEqual({
      deviceId: view.id,
      token: expect.stringMatching(/^pgk_[A-Za-z0-9_-]{43}$/),
      deviceName: 'Asosiy kirish',
      schoolName: expect.any(String),
      heartbeatSeconds: 60,
    });
    const { token } = paired.json();
    expect((await device('pair', { code: pairCode })).json().code).toBe('GATE_CODE_INVALID');

    const list = await devices(w.director, 'GET');
    expect(list.json().items).toEqual([
      expect.objectContaining({ id: view.id, state: 'ONLINE', pairedAt: NOW.toISOString(), pairCodeExpiresAt: null, hostname: 'gate-pi', version: '1.0.0', clockSynced: null }),
    ]);
    expect(list.body).not.toContain(token);
    const row = await t.prisma.schoolGateDevice.findUniqueOrThrow({ where: { id: view.id } });
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row.pairCodeHash).toBeNull();
    const actions = (await t.prisma.schoolAuditLog.findMany({ where: { schoolId: w.schoolId, action: { startsWith: 'gate.' } }, orderBy: { at: 'asc' } })).map((a) => [a.action, a.channel]);
    expect(actions).toEqual([
      ['gate.create', 'PANEL'],
      ['gate.pair', 'SYSTEM'],
    ]);
  });

  it("tegish: kiosk qoidasi, o'qigich bo'yicha alohida, mas'ul xodim nomidan; qurilmaga ism qaytmaydi", async () => {
    for (const [student, uid] of [[w.vali, UID_VALI], [w.malika, UID_MALIKA], [w.bek, UID_BEK]] as const) {
      expect((await assignCard(student, uid)).statusCode).toBe(201);
    }
    const gate = await pairedDevice(w.admin);

    const vali = await device('tap', { uid: '04A1B2C3D4E5F6', reader: 'A' }, gate.token);
    expect(vali.statusCode).toBe(200);
    expect(vali.json()).toEqual({ result: 'IN', time: '07:52', suspicious: false, status: 'PRESENT', holder: 'STUDENT' });
    // Ikkinchi o'qigichda shu soniyada boshqa karta — «shubhali» emas (har o'qigich alohida).
    expect((await device('tap', { uid: UID_MALIKA, reader: 'B' }, gate.token)).json()).toMatchObject({ result: 'IN', suspicious: false });
    // Shu o'qigichda 3 soniya ichida boshqa karta — «shubhali».
    expect((await device('tap', { uid: UID_BEK, reader: 'A' }, gate.token)).json()).toMatchObject({ result: 'IN', suspicious: true });
    expect((await device('tap', { uid: UID_VALI, reader: 'A' }, gate.token)).json().result).toBe('NONE');
    expect((await device('tap', { uid: '04:00:00:00:00:00:01', reader: 'A' }, gate.token)).json()).toMatchObject({ result: 'UNKNOWN', holder: null });

    const record = await t.prisma.schoolAttendance.findUniqueOrThrow({ where: { studentId_date: { studentId: w.vali, date: DAY } } });
    expect(record).toMatchObject({ status: 'PRESENT', inAt: '07:52', source: 'CARD' });
    expect(t.fcm.pushesTo(w.parent.userId).map((p) => p.data?.kind)).toEqual(['ARRIVED']);
    const taps = await t.prisma.schoolCardTap.findMany({ where: { schoolId: w.schoolId }, orderBy: { at: 'asc' } });
    const prefix = `g:${gate.id.slice(0, 8)}:`;
    expect(taps.map((tap) => [tap.kioskId, tap.staffId])).toEqual([
      [`${prefix}A`, w.admin.staffId],
      [`${prefix}B`, w.admin.staffId],
      [`${prefix}A`, w.admin.staffId],
      [`${prefix}A`, w.admin.staffId],
      [`${prefix}A`, w.admin.staffId],
    ]);
    expect((await devices(w.admin, 'GET')).json().items[0].lastTapAt).toBe(NOW.toISOString());
  });

  it("xodim kartasi, oflayn navbat vaqti va noto'g'ri tegish", async () => {
    const staffCard = await t.app.inject({
      method: 'POST',
      url: '/api/school/staff-time/cards',
      headers: { authorization: `Bearer ${w.director.token}` },
      payload: { staffId: w.teacher.staffId, uid: UID_TEACHER },
    });
    expect(staffCard.statusCode).toBe(201);
    expect((await assignCard(w.vali, UID_VALI)).statusCode).toBe(201);
    const gate = await pairedDevice(w.director);

    expect((await device('tap', { uid: UID_TEACHER, reader: 'A' }, gate.token)).json()).toMatchObject({ result: 'IN', holder: 'STAFF' });
    const staffTap = await t.prisma.schoolCardTap.findFirstOrThrow({ where: { holderStaffId: w.teacher.staffId } });
    expect(staffTap).toMatchObject({ staffId: w.director.staffId, kioskId: `g:${gate.id.slice(0, 8)}:A` });

    // Internet yo'q paytdagi tegish keyin asl vaqti bilan keladi.
    const queued = await device('tap', { uid: UID_VALI, reader: 'B', tappedAt: at(DAY, '07:40').toISOString() }, gate.token);
    expect(queued.json()).toMatchObject({ result: 'IN', time: '07:40' });
    expect(await t.prisma.schoolAttendance.findUniqueOrThrow({ where: { studentId_date: { studentId: w.vali, date: DAY } } })).toMatchObject({ inAt: '07:40' });

    const stale = await device('tap', { uid: UID_VALI, reader: 'B', tappedAt: new Date(NOW.getTime() - 13 * 3_600_000).toISOString() }, gate.token);
    expect(stale.statusCode).toBe(400);
    expect((await device('tap', { uid: UID_VALI, reader: 'bad reader!' }, gate.token)).statusCode).toBe(400);
    expect((await device('tap', { reader: 'A' }, gate.token)).statusCode).toBe(400);
  });

  it("kalit: yo'q, buzuq yoki o'chirilgan — 401; yurak urishi server vaqtini va holatni beradi", async () => {
    const gate = await pairedDevice(w.director);
    expect((await device('tap', { uid: UID_VALI, reader: 'A' })).json()).toMatchObject({ statusCode: 401, code: 'GATE_TOKEN_INVALID' });
    expect((await device('tap', { uid: UID_VALI, reader: 'A' }, 'pgk_wrong')).statusCode).toBe(401);
    expect((await device('heartbeat', {}, `pgk_${'A'.repeat(43)}`)).json().code).toBe('GATE_TOKEN_INVALID');
    // Xodim tokeni qurilma kaliti o'rnida ishlamaydi.
    expect((await device('tap', { uid: UID_VALI, reader: 'A' }, w.duty.token)).statusCode).toBe(401);

    setNow(t, at(DAY, '09:30'));
    const beat = await device(
      'heartbeat',
      {
        version: '1.0.1',
        hostname: 'gate-pi',
        uptimeSec: 3600,
        queueSize: 2,
        clockSynced: true,
        dropped: 0,
        readers: [
          { key: 'A', label: 'Chap eshik', connected: true, lastTapAt: at(DAY, '08:10').toISOString() },
          { key: 'B', label: "O'ng eshik", connected: false, lastTapAt: null },
        ],
      },
      gate.token,
    );
    expect(beat.statusCode).toBe(200);
    expect(beat.json()).toEqual({ serverTime: at(DAY, '09:30').toISOString(), deviceName: 'Asosiy kirish', heartbeatSeconds: 60 });
    expect((await device('heartbeat', {}, gate.token)).statusCode).toBe(200);
    const tooMany = Array.from({ length: 9 }, (_, i) => ({ key: `r${i}` }));
    expect((await device('heartbeat', { readers: tooMany }, gate.token)).statusCode).toBe(400);
    await device('heartbeat', { version: '1.0.1', queueSize: 2, clockSynced: true, readers: [{ key: 'A', label: 'Chap eshik' }, { key: 'B', label: "O'ng eshik", connected: false }] }, gate.token);

    const [view] = (await devices(w.director, 'GET')).json().items;
    expect(view).toMatchObject({
      state: 'ONLINE',
      version: '1.0.1',
      queueSize: 2,
      clockSynced: true,
      lastSeenAt: at(DAY, '09:30').toISOString(),
      readers: [
        { key: 'A', label: 'Chap eshik', connected: true, lastTapAt: null },
        { key: 'B', label: "O'ng eshik", connected: false, lastTapAt: null },
      ],
    });
    setNow(t, at(DAY, '09:34'));
    expect((await devices(w.director, 'GET')).json().items[0].state).toBe('OFFLINE');
  });

  it("nomlash, qayta ulash (eski kalit bekor) va o'chirish", async () => {
    const gate = await pairedDevice(w.director);
    const renamed = await devices(w.admin, 'PATCH', `/${gate.id}`, { name: 'Sport zali eshigi' });
    expect(renamed.json().device).toMatchObject({ id: gate.id, name: 'Sport zali eshigi' });
    expect((await devices(w.admin, 'PATCH', `/${gate.id}`, { name: ' ' })).json().message).toBe('name: errors.form.required');
    expect((await devices(w.admin, 'PATCH', `/${gate.id}`, { name: 'x'.repeat(61) })).json().message).toBe('name: errors.form.tooLong');
    expect((await device('heartbeat', {}, gate.token)).json().deviceName).toBe('Sport zali eshigi');

    // Yangi kod: mas'ul — kodni olgan xodim; eski qurilma kod ishlatilguncha ishlayveradi.
    const fresh = await devices(w.admin, 'POST', `/${gate.id}/pair-code`);
    expect(fresh.statusCode).toBe(200);
    expect(fresh.json().device.pairCodeExpiresAt).toBe(fresh.json().pairCodeExpiresAt);
    expect((await device('heartbeat', {}, gate.token)).statusCode).toBe(200);
    const repaired = await device('pair', { code: fresh.json().pairCode, hostname: 'gate-new' });
    expect(repaired.json().deviceId).toBe(gate.id);
    expect((await device('heartbeat', {}, gate.token)).statusCode).toBe(401);
    expect((await device('heartbeat', {}, repaired.json().token)).statusCode).toBe(200);
    const owner = await t.prisma.schoolGateDevice.findUniqueOrThrow({ where: { id: gate.id } });
    expect(owner.ownerStaffId).toBe(w.admin.staffId);

    const removed = await devices(w.director, 'DELETE', `/${gate.id}`);
    expect(removed.json()).toEqual({ ok: true });
    expect((await device('tap', { uid: UID_VALI, reader: 'A' }, repaired.json().token)).statusCode).toBe(401);
    expect((await devices(w.director, 'GET')).json().items).toEqual([]);
    expect((await devices(w.director, 'POST', `/${gate.id}/pair-code`)).statusCode).toBe(404);
    expect((await devices(w.director, 'DELETE', `/${gate.id}`)).statusCode).toBe(404);
    const actions = (await t.prisma.schoolAuditLog.findMany({ where: { action: { startsWith: 'gate.' } }, orderBy: { at: 'asc' } })).map((a) => a.action);
    expect(actions).toEqual(['gate.create', 'gate.pair', 'gate.rename', 'gate.pairCode', 'gate.pair', 'gate.revoke']);
  });

  it("ruxsat va ajratish: navbatchi / o'qituvchi — 403, boshqa maktab qurilmani ko'rmaydi", async () => {
    const gate = await pairedDevice(w.director);
    for (const s of [w.duty, w.teacher, w.homeroom, w.psych]) {
      expect((await devices(s, 'GET')).statusCode).toBe(403);
      expect((await devices(s, 'POST', '', { name: 'Kirish' })).statusCode).toBe(403);
    }
    const other = await seedWorld(t, 'other-school');
    expect((await devices(other.director, 'GET')).json().items).toEqual([]);
    expect((await devices(other.director, 'PATCH', `/${gate.id}`, { name: 'Begona' })).statusCode).toBe(404);
    expect((await devices(other.director, 'DELETE', `/${gate.id}`)).statusCode).toBe(404);
    expect((await devices(other.director, 'POST', `/${gate.id}/pair-code`)).statusCode).toBe(404);
  });

  it("chegara: 10 ta qurilma; o'chirilgani hisobga kirmaydi", async () => {
    const ids: string[] = [];
    for (let i = 1; i <= 10; i++) ids.push((await devices(w.director, 'POST', '', { name: `Kirish ${i}` })).json().device.id);
    const over = await devices(w.director, 'POST', '', { name: 'Kirish 11' });
    expect(over.statusCode).toBe(409);
    expect(over.json()).toMatchObject({ code: 'GATE_LIMIT', limit: 10 });
    await devices(w.director, 'DELETE', `/${ids[0]}`);
    expect((await devices(w.director, 'POST', '', { name: 'Kirish 11' })).statusCode).toBe(201);
  });

  it("kod muddati (30 daqiqa) va to'xtatilgan maktab", async () => {
    const created = (await devices(w.director, 'POST', '', { name: 'Asosiy kirish' })).json();
    setNow(t, new Date(NOW.getTime() + 31 * 60_000));
    expect((await device('pair', { code: created.pairCode })).json().code).toBe('GATE_CODE_INVALID');
    expect((await devices(w.director, 'GET')).json().items[0]).toMatchObject({ state: 'PENDING', pairCodeExpiresAt: null });

    setNow(t, NOW);
    const gate = await pairedDevice(w.director, 'Ikkinchi kirish');
    await t.prisma.school.update({ where: { id: w.schoolId }, data: { status: 'SUSPENDED' } });
    const blocked = await device('tap', { uid: UID_VALI, reader: 'A' }, gate.token);
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json().code).toBe('SCHOOL_SUSPENDED');
  });

  it("ulash kodi IP bo'yicha cheklangan (tanlab topishga qarshi)", async () => {
    const codes = await Promise.all(Array.from({ length: 25 }, () => device('pair', { code: 'ZZZZ-ZZZZ' })));
    const limited = codes.filter((r) => r.statusCode === 429);
    expect(limited.length).toBeGreaterThan(0);
    expect(limited[0]!.json()).toMatchObject({ code: 'RATE_LIMITED', retryAfterSeconds: expect.any(Number) });
  });
});
