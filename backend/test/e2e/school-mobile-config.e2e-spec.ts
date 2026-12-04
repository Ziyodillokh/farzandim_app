// TZ U09, P22: «Parvoz Ustoz» sozlamasi — eng kichik versiya (`config/app-versions.json` → teacher), eski ilova 426,
// maktab bo'yicha o'chirish kaliti (admin) va audit kanali / sessiyasi.

import { resetDb } from './db';
import { createModerator, TestModerator } from './factories';
import { createSchool, login, LoggedIn } from './school-fixtures';
import { deviceBody, newDevice, signedRefresh } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

/** Repodagi `config/app-versions.json` → teacher.minSupported. */
const MIN = '1.0.0';
const OLD = '0.9.0';

describe('«Parvoz Ustoz» sozlamasi, versiya va o\'chirish kaliti (P22)', () => {
  let t: TestApp;
  let schoolId: string;
  let classB: string;
  let director: LoggedIn;
  let admin: TestModerator;

  const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', token: string, url: string, opts: { payload?: object; version?: string } = {}) =>
    t.app.inject({
      method,
      url: `/api${url}`,
      headers: { authorization: `Bearer ${token}`, ...(opts.version && { 'x-app-version': opts.version }) },
      ...(opts.payload && { payload: opts.payload }),
    });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    const { school } = await createSchool(t.prisma);
    schoolId = school.id;
    const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId } });
    classB = (await t.prisma.schoolClass.create({ data: { schoolId, grade: 8, letter: 'B', name: '8-B', shiftId: shift.id } })).id;
    director = await login(t.app, 'direktor');
    admin = await createModerator(t.prisma, ['manage_schools']);
  });

  afterAll(() => t.close());

  async function issueCode() {
    const staff = await t.prisma.schoolStaff.create({ data: { schoolId, fullName: 'Rahimova Nigora', role: 'TEACHER' } });
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId, staffId: staff.id, classId: classB, subject: 'PHYSICS', startsOn: '2000-01-01' } });
    const code = (await call('POST', director.token, `/school/staff/${staff.id}/app-code`)).json().code as string;
    return { staff, code };
  }

  const activate = (code: string, device = newDevice(), appVersion = MIN) =>
    t.app.inject({ method: 'POST', url: '/api/school/auth/mobile/activate', payload: { code, device: { ...deviceBody(device), appVersion } } });

  async function phone() {
    const { staff, code } = await issueCode();
    const device = newDevice();
    const res = await activate(code, device);
    expect(res.statusCode).toBe(200);
    return { staff, device, ...(res.json() as { accessToken: string; refreshToken: string; sessionId: string }) };
  }

  it('GET /school/mobile/config — tokensiz: yangilash shartmi, eng kichik / oxirgi versiya, server vaqti', async () => {
    const old = await t.app.inject({ method: 'GET', url: `/api/school/mobile/config?platform=android&version=${OLD}` });
    expect(old.statusCode).toBe(200);
    expect(old.json()).toMatchObject({ platform: 'ANDROID', minSupported: MIN, updateRequired: true, serverTime: expect.any(Number) });
    const current = await t.app.inject({ method: 'GET', url: `/api/school/mobile/config?platform=ios&version=${MIN}` });
    expect(current.json()).toMatchObject({ platform: 'IOS', updateRequired: false });
  });

  it('eski ilova — 426 UPDATE_REQUIRED (so\'rov, refresh, ulanish); kod sarflanmaydi; panelga ta\'sir yo\'q', async () => {
    const p = await phone();
    const old = await call('GET', p.accessToken, '/school/auth/me', { version: OLD });
    expect(old.statusCode).toBe(426);
    expect(old.json()).toMatchObject({ code: 'UPDATE_REQUIRED', minVersion: MIN });
    expect((await call('GET', p.accessToken, '/school/auth/me', { version: MIN })).statusCode).toBe(200);
    expect((await call('GET', p.accessToken, '/school/auth/me')).statusCode).toBe(200);
    expect((await call('GET', director.token, '/school/auth/me', { version: OLD })).statusCode).toBe(200);

    const refresh = await t.app.inject({
      method: 'POST',
      url: '/api/school/auth/mobile/refresh',
      headers: { 'x-app-version': OLD },
      payload: signedRefresh(p.device, p.refreshToken),
    });
    expect(refresh.json().code).toBe('UPDATE_REQUIRED');

    const { staff, code } = await issueCode();
    expect((await activate(code, newDevice(), OLD)).statusCode).toBe(426);
    const row = await t.prisma.schoolStaffActivationCode.findFirstOrThrow({ where: { staffId: staff.id } });
    expect({ attempts: row.attempts, usedAt: row.usedAt }).toEqual({ attempts: 0, usedAt: null });
  });

  it('admin «Parvoz Ustoz» ni maktabda o\'chiradi — telefon 403 APP_DISABLED, sessiya saqlanadi, panel ishlaydi; yoqilgach davom etadi', async () => {
    const p = await phone();
    const off = await call('PATCH', admin.token, `/admin/schools/${schoolId}/ustoz`, { payload: { enabled: false } });
    expect(off.statusCode).toBe(200);
    expect(off.json()).toMatchObject({ id: schoolId, ustozEnabled: false });

    expect((await call('GET', p.accessToken, '/school/auth/me')).json().code).toBe('APP_DISABLED');
    const refresh = await t.app.inject({ method: 'POST', url: '/api/school/auth/mobile/refresh', payload: signedRefresh(p.device, p.refreshToken) });
    expect(refresh.json().code).toBe('APP_DISABLED');
    const { code } = await issueCode();
    expect((await activate(code)).json().code).toBe('APP_DISABLED');
    expect((await call('GET', director.token, '/school/auth/me')).statusCode).toBe(200);
    expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: p.sessionId } })).revokedAt).toBeNull();

    expect((await call('PATCH', admin.token, `/admin/schools/${schoolId}/ustoz`, { payload: { enabled: true } })).json().ustozEnabled).toBe(true);
    expect((await call('GET', p.accessToken, '/school/auth/me')).statusCode).toBe(200);

    const log = await t.prisma.schoolAuditLog.findMany({ where: { schoolId, action: { in: ['school.ustozDisable', 'school.ustozEnable'] } }, orderBy: { at: 'asc' } });
    expect(log.map((l) => [l.action, l.channel])).toEqual([
      ['school.ustozDisable', 'SYSTEM'],
      ['school.ustozEnable', 'SYSTEM'],
    ]);
  });

  it('kalitni faqat maktablar ruxsati bor admin boshqaradi; noto\'g\'ri tana — 400; noma\'lum maktab — 404', async () => {
    const other = await createModerator(t.prisma, ['manage_learning']);
    expect((await call('PATCH', other.token, `/admin/schools/${schoolId}/ustoz`, { payload: { enabled: false } })).statusCode).toBe(403);
    expect((await call('PATCH', admin.token, `/admin/schools/${schoolId}/ustoz`, { payload: { enabled: 'no' } })).statusCode).toBe(400);
    expect((await call('PATCH', admin.token, '/admin/schools/00000000-0000-4000-8000-000000000000/ustoz', { payload: { enabled: false } })).statusCode).toBe(404);
    expect((await call('GET', admin.token, `/admin/schools/${schoolId}`)).json().ustozEnabled).toBe(true);
  });

  it('audit: ilovadagi amal — MOBILE va telefon sessiyasi; paneldagi — PANEL va panel sessiyasi; jurnal javobida kanal bor', async () => {
    const p = await phone();
    const activation = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { action: 'auth.mobileActivate' } });
    expect({ channel: activation.channel, sessionId: activation.sessionId }).toEqual({ channel: 'MOBILE', sessionId: p.sessionId });

    await call('POST', director.token, `/school/staff/${p.staff.id}/mobile-revoke`);
    const revoke = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { action: 'staff.mobileRevoke' } });
    const directorSession = await t.prisma.schoolStaffSession.findFirstOrThrow({ where: { staff: { username: 'direktor' }, channel: 'WEB' } });
    expect({ channel: revoke.channel, sessionId: revoke.sessionId }).toEqual({ channel: 'PANEL', sessionId: directorSession.id });

    const list = (await call('GET', director.token, '/school/audit?limit=50')).json().items as Array<{ action: string; channel?: string }>;
    expect(list.find((e) => e.action === 'auth.mobileActivate')?.channel).toBe('MOBILE');
    expect(list.find((e) => e.action === 'staff.mobileRevoke')?.channel).toBe('PANEL');
  });
});
