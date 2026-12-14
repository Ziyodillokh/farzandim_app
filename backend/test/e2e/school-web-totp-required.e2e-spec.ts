// Q13 (egasi qarori 2026-12-09): direktor va admin uchun panelda 2FA pilotdan oldin majburiy. 2FA yoqmagan rahbar
// panelga kiradi, lekin faqat `/me`, parol almashtirish va 2FA yoqish yo'llari ochiq — qolgani 403 TOTP_SETUP_REQUIRED;
// yoqilgach to'siq darhol yo'qoladi. Boshqa rollar o'zgarmaydi. Ilovada 2FA yo'q (egasi qarori 2026-12-11) — panel 2FA si
// o'zgarishsiz qoladi: rahbar telefonga faqat shu paneldan olingan kod bilan ulanadi.

import * as speakeasy from 'speakeasy';
import { WebTotpPolicy } from '../../src/school/auth/web-totp.policy';
import { resetDb } from './db';
import { createSchool, createStaff, login, LoggedIn, PASSWORD } from './school-fixtures';
import { deviceBody, newDevice } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

describe('Q13: panelda direktor va admin uchun 2FA majburiy', () => {
  let t: TestApp;
  let schoolId: string;

  const call = (s: LoggedIn, method: 'GET' | 'POST', url: string, payload?: object) =>
    t.app.inject({ method, url: `/api/school${url}`, headers: { authorization: `Bearer ${s.token}` }, ...(payload && { payload }) });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    jest.restoreAllMocks();
    // Test muhitida umumiy o'chirilgan (boshqa e2e'lar 2FA siz direktor bilan ishlaydi) — bu yerda yoqiladi.
    jest.spyOn(t.app.get(WebTotpPolicy), 'enabled').mockReturnValue(true);
    ({ school: { id: schoolId } } = await createSchool(t.prisma));
  });

  afterAll(() => t.close());

  /** Panel 2FA oqimi: sir → joriy kod bilan yoqish. */
  async function enable(s: LoggedIn): Promise<void> {
    const setup = await call(s, 'POST', '/auth/2fa/setup');
    expect(setup.statusCode).toBe(200);
    const code = speakeasy.totp({ secret: setup.json().secret, encoding: 'base32' });
    expect((await call(s, 'POST', '/auth/2fa/enable', { code })).statusCode).toBe(204);
  }

  it('2FA siz direktor: faqat /me va 2FA yoqish; boshqasi — 403 TOTP_SETUP_REQUIRED; yoqilgach — darhol ochiq', async () => {
    const director = await login(t.app, 'direktor');
    const me = await call(director, 'GET', '/auth/me');
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ totpEnabled: false, totpSetupRequired: true });

    const blocked = await call(director, 'GET', '/staff');
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json()).toMatchObject({ code: 'TOTP_SETUP_REQUIRED' });

    await enable(director);
    expect((await call(director, 'GET', '/staff')).statusCode).toBe(200);
    expect((await call(director, 'GET', '/auth/me')).json()).toMatchObject({ totpEnabled: true, totpSetupRequired: false });
  });

  it("admin ham; sinf rahbari — to'siqsiz", async () => {
    await createStaff(t.prisma, schoolId, 'ADMIN', 'admin');
    const admin = await login(t.app, 'admin');
    expect((await call(admin, 'GET', '/classes')).json()).toMatchObject({ code: 'TOTP_SETUP_REQUIRED' });

    await createStaff(t.prisma, schoolId, 'HOMEROOM', 'rahbar');
    const homeroom = await login(t.app, 'rahbar');
    expect((await call(homeroom, 'GET', '/auth/me')).json()).toMatchObject({ totpSetupRequired: false });
    expect((await call(homeroom, 'GET', '/classes')).statusCode).toBe(200);
  });

  it('vaqtinchalik parol — avval parol almashtiriladi (PASSWORD_CHANGE_REQUIRED), keyin 2FA', async () => {
    const director = await login(t.app, 'direktor');
    await t.prisma.schoolStaff.updateMany({ where: { schoolId, role: 'DIRECTOR' }, data: { mustChangePassword: true } });
    expect((await call(director, 'POST', '/auth/2fa/setup')).json()).toMatchObject({ code: 'PASSWORD_CHANGE_REQUIRED' });
  });

  it("majburiy rolda 2FA ni o'chirib bo'lmaydi — 403 TOTP_REQUIRED", async () => {
    const director = await login(t.app, 'direktor');
    await enable(director);
    const res = await call(director, 'POST', '/auth/2fa/disable', { password: 'Parvoz-School-2026' });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: 'TOTP_REQUIRED' });
    expect(await t.prisma.schoolStaff.count({ where: { schoolId, role: 'DIRECTOR', totpEnabled: true } })).toBe(1);
  });

  it("ilovadan 2FA olib tashlangach ham panel o'zgarmagan: direktor panelga faqat TOTP bilan kiradi, telefonga parol bilan — 403 LEADER_CODE_ONLY, kodni o'zi oladi", async () => {
    const director = await login(t.app, 'direktor');
    const setup = await call(director, 'POST', '/auth/2fa/setup');
    const secret = setup.json().secret as string;
    expect((await call(director, 'POST', '/auth/2fa/enable', { code: speakeasy.totp({ secret, encoding: 'base32' }) })).statusCode).toBe(204);

    const creds = { school: 'test-school', username: 'direktor', password: PASSWORD };
    const web = (payload: object) => t.app.inject({ method: 'POST', url: '/api/school/auth/login', payload });
    expect((await web(creds)).json()).toMatchObject({ statusCode: 401, code: 'TOTP_REQUIRED' });
    const next = speakeasy.totp({ secret, encoding: 'base32', time: Math.floor(Date.now() / 1000) + 30 });
    const ok = await web({ ...creds, totp: next });
    expect(ok.statusCode).toBe(200);

    const phone = await t.app.inject({ method: 'POST', url: '/api/school/auth/mobile/login', payload: { ...creds, device: deviceBody(newDevice()) } });
    expect(phone.json()).toMatchObject({ statusCode: 403, code: 'LEADER_CODE_ONLY' });

    // Ishonch zanjiri: 2FA bilan kirgan panel sessiyasi o'z qatoridan ilova kodini oladi.
    const session: LoggedIn = { token: ok.json().accessToken, cookie: '', me: ok.json().me };
    expect((await call(session, 'POST', `/staff/${session.me.staff.id}/app-code`)).statusCode).toBe(201);
  });

  it("siyosat o'chiq (muhit) — avvalgidek, to'siq yo'q", async () => {
    jest.spyOn(t.app.get(WebTotpPolicy), 'enabled').mockReturnValue(false);
    const director = await login(t.app, 'direktor');
    expect((await call(director, 'GET', '/auth/me')).json()).toMatchObject({ totpSetupRequired: false, totpAvailable: false });
    expect((await call(director, 'GET', '/staff')).statusCode).toBe(200);
  });

  it("siyosat o'chiq (egasi qarori 2026-12-14): 2FA ni avval yoqqan direktor ham faqat login + parol bilan kiradi; qayta yoqilsa — yana kod", async () => {
    const policy = jest.spyOn(t.app.get(WebTotpPolicy), 'enabled').mockReturnValue(true);
    const director = await login(t.app, 'direktor');
    await enable(director);

    policy.mockReturnValue(false);
    const creds = { school: 'test-school', username: 'direktor', password: PASSWORD };
    const web = () => t.app.inject({ method: 'POST', url: '/api/school/auth/login', payload: creds });
    const plain = await web();
    expect(plain.statusCode).toBe(200);
    expect(plain.json().me).toMatchObject({ totpEnabled: true, totpAvailable: false, totpSetupRequired: false });

    // Sir bazada qoladi: siyosat qayta yoqilganda kod yana so'raladi.
    policy.mockReturnValue(true);
    expect((await web()).json()).toMatchObject({ statusCode: 401, code: 'TOTP_REQUIRED' });
  });
});
