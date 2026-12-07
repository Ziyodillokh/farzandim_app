// TZ P11 (U02, U03, U05, U06, U07): «Parvoz Ustoz» mobil sessiyasi — zaxira kirish, qurilma kaliti bilan imzolangan
// refresh, rotatsiya tuzatmasi, bitta telefon, «Qurilmalarim», «Ilovadan chiqarish», telefonda huquq faqat vakolatdan.

import * as speakeasy from 'speakeasy';
import { SCHOOL_ROLES } from '../../src/school/auth/permissions';
import { SchoolTotpService } from '../../src/school/auth/school-totp.service';
import { MobileAuthService } from '../../src/school/mobile/mobile-auth.service';
import { resetDb } from './db';
import { createSchool, createStaff, login, PASSWORD } from './school-fixtures';
import { Device, deviceBody, newDevice, signedRefresh as signed } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

describe('«Parvoz Ustoz» mobil sessiyasi (P11)', () => {
  let t: TestApp;
  let schoolId: string;
  let directorId: string;
  let classB: string;

  const post = (url: string, payload?: object, headers: Record<string, string> = {}) =>
    t.app.inject({ method: 'POST', url: `/api/school${url}`, payload, headers });
  const call = (method: 'GET' | 'DELETE' | 'POST', token: string, url: string) =>
    t.app.inject({ method, url: `/api/school${url}`, headers: { authorization: `Bearer ${token}` } });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    const { school, director } = await createSchool(t.prisma);
    schoolId = school.id;
    directorId = director.id;
    const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId } });
    classB = (await t.prisma.schoolClass.create({ data: { schoolId, grade: 8, letter: 'B', name: '8-B', shiftId: shift.id } })).id;
  });

  afterAll(() => t.close());

  /** Vebda yoqilgan TOTP (panel «2FA» oqimi natijasi). */
  async function enableTotp(staffId: string): Promise<string> {
    const secret = await t.app.get(SchoolTotpService).createSecret(staffId);
    await t.prisma.schoolStaff.update({ where: { id: staffId }, data: { totpEnabled: true } });
    return secret;
  }

  async function teacher(username = 'ustoz', classIds = [classB]) {
    const staff = await createStaff(t.prisma, schoolId, 'TEACHER', username, classIds);
    return { staff, secret: await enableTotp(staff.id) };
  }

  /** Zaxira kirish; TOTP qadami har safar bo'shatiladi (bir testda bir necha kirish). */
  async function mobileLogin(staffId: string, username: string, secret: string | null, device: Device, over: object = {}) {
    await t.prisma.schoolStaff.update({ where: { id: staffId }, data: { totpLastStep: null } });
    return post('/auth/mobile/login', {
      school: 'test-school',
      username,
      password: PASSWORD,
      ...(secret && { totp: speakeasy.totp({ secret, encoding: 'base32' }) }),
      device: deviceBody(device),
      ...over,
    });
  }

  /** Panelga kirish (TOTP yoqilgan xodim — kod bilan). */
  async function webLogin(staffId: string, username: string, secret: string) {
    await t.prisma.schoolStaff.update({ where: { id: staffId }, data: { totpLastStep: null } });
    const res = await post('/auth/login', { school: 'test-school', username, password: PASSWORD, totp: speakeasy.totp({ secret, encoding: 'base32' }) });
    expect(res.statusCode).toBe(200);
    return { token: res.json().accessToken as string };
  }

  const refresh = (body: object) => post('/auth/mobile/refresh', body);

  async function connected(username = 'ustoz', classIds = [classB]) {
    const { staff, secret } = await teacher(username, classIds);
    const device = newDevice();
    const res = await mobileLogin(staff.id, username, secret, device);
    expect(res.statusCode).toBe(200);
    return { staff, secret, device, body: res.json() as { accessToken: string; refreshToken: string; sessionId: string; me: Record<string, unknown> } };
  }

  describe('zaxira kirish (U02)', () => {
    it('tokenlar tanada, MOBILE sessiya qurilma kaliti bilan; telefonda /me — faqat vakolat', async () => {
      const { staff, device, body } = await connected();
      expect(body.refreshToken.startsWith(`${body.sessionId}.`)).toBe(true);
      expect(body.me).toMatchObject({ scope: 'OWN_CLASS', classIds: [classB], classes: [{ id: classB, hats: ['TEACHER'] }] });
      expect([...(body.me.permissions as string[])].sort()).toEqual([...SCHOOL_ROLES.TEACHER.permissions].sort());

      const session = await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: body.sessionId } });
      expect(session).toMatchObject({ staffId: staff.id, channel: 'MOBILE', devicePublicKey: device.publicKey, deviceName: 'Samsung A14', devicePlatform: 'ANDROID', appVersion: '1.0.0' });
      expect(session.absoluteExpiresAt!.toISOString()).toMatch(/-08-31T18:59:59\.999Z$/);
      expect(session.expiresAt.getTime()).toBeLessThanOrEqual(session.absoluteExpiresAt!.getTime());
      expect(await t.prisma.schoolAuditLog.count({ where: { action: 'auth.mobileLogin', actorId: staff.id } })).toBe(1);

      expect((await call('GET', body.accessToken, '/auth/me')).statusCode).toBe(200);
      expect((await call('GET', body.accessToken, '/staff')).json().code).toBe('MOBILE_NOT_ALLOWED');
    });

    it('cookie o\'rnatilmaydi — token faqat javob tanasida', async () => {
      const { staff, secret } = await teacher();
      const res = await mobileLogin(staff.id, 'ustoz', secret, newDevice());
      expect(res.cookies).toEqual([]);
    });

    it('TOTP vebda yoqilmagan, kod yo\'q, vaqtinchalik parol, psixolog, vakolatsiz, buzuq kalit — sessiya yo\'q', async () => {
      const device = newDevice();
      const noTotp = await createStaff(t.prisma, schoolId, 'TEACHER', 'totpsiz', [classB]);
      expect((await mobileLogin(noTotp.id, 'totpsiz', null, device)).json().code).toBe('TOTP_SETUP_REQUIRED');

      const { staff, secret } = await teacher();
      expect((await mobileLogin(staff.id, 'ustoz', null, device)).json().code).toBe('TOTP_REQUIRED');
      expect((await mobileLogin(staff.id, 'ustoz', secret, device, { password: 'notogri-parol' })).json().code).toBe('INVALID_CREDENTIALS');
      expect((await mobileLogin(staff.id, 'ustoz', secret, { ...device, publicKey: 'kalit-emas' })).statusCode).toBe(400);

      await t.prisma.schoolStaff.update({ where: { id: staff.id }, data: { mustChangePassword: true } });
      expect((await mobileLogin(staff.id, 'ustoz', secret, device)).json().code).toBe('PASSWORD_CHANGE_REQUIRED');

      const psych = await createStaff(t.prisma, schoolId, 'PSYCHOLOGIST', 'psixolog');
      expect((await mobileLogin(psych.id, 'psixolog', await enableTotp(psych.id), device)).json().code).toBe('MOBILE_PANEL_ONLY');

      const idle = await teacher('yuklamasiz', []);
      expect((await mobileLogin(idle.staff.id, 'yuklamasiz', idle.secret, device)).json().code).toBe('MOBILE_NO_ASSIGNMENT');

      expect(await t.prisma.schoolStaffSession.count({ where: { channel: 'MOBILE' } })).toBe(0);
    });

    it('AT-U07 + U52: 8-B da dars beradigan direktor 2FA bilan — o\'qituvchi qobig\'ida faqat 8-B, rahbar qobig\'i ham; panel yo\'li — 403', async () => {
      await t.prisma.schoolTeachingAssignment.create({ data: { schoolId, staffId: directorId, classId: classB, subject: 'MATH', startsOn: '2000-01-01' } });
      const res = await mobileLogin(directorId, 'direktor', await enableTotp(directorId), newDevice());
      const me = res.json().me;
      expect(me.scope).toBe('OWN_CLASS');
      expect(me.shells).toEqual(['TEACHER', 'LEADER']);
      expect(me.classes.map((c: { id: string }) => c.id)).toEqual([classB]);
      expect(me.permissions).not.toContain('settings.manage');
      expect((await call('GET', res.json().accessToken, '/staff')).json().code).toBe('MOBILE_NOT_ALLOWED');
      expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: res.json().sessionId } })).mfaAt).not.toBeNull();
    });

    it('U52: dars bermaydigan direktor ham 2FA bilan ulanadi — faqat rahbar qobig\'i', async () => {
      const res = await mobileLogin(directorId, 'direktor', await enableTotp(directorId), newDevice());
      expect(res.statusCode).toBe(200);
      expect(res.json().me).toMatchObject({ shells: ['LEADER'], classes: [] });
      expect((await mobileLogin(directorId, 'direktor', null, newDevice())).json().code).toBe('TOTP_REQUIRED');
    });

    it('bitta telefon: yangi ulanish eski MOBILE sessiyani yopadi, panel sessiyasiga tegmaydi', async () => {
      const { staff, secret, device, body: first } = await connected();
      const web = await webLogin(staff.id, 'ustoz', secret);
      const second = await mobileLogin(staff.id, 'ustoz', secret, newDevice());
      expect(second.statusCode).toBe(200);

      expect((await refresh(signed(device, first.refreshToken))).json().code).toBe('SESSION_REVOKED');
      expect((await call('GET', web.token, '/auth/me')).statusCode).toBe(200);
      expect(await t.prisma.schoolStaffSession.count({ where: { staffId: staff.id, channel: 'MOBILE', revokedAt: null } })).toBe(1);
    });
  });

  describe('imzolangan refresh (U03, U05)', () => {
    it('aylanadi; takror — REPLAY; boshqa kalit — DEVICE_SIGNATURE_INVALID; soat farqi — CLOCK_SKEW', async () => {
      const { device, body } = await connected();
      const request = signed(device, body.refreshToken);
      const ok = await refresh(request);
      expect(ok.statusCode).toBe(200);
      const next = ok.json();
      expect(next.refreshToken).not.toBe(body.refreshToken);
      expect(next.sessionId).toBe(body.sessionId);
      expect((await call('GET', next.accessToken, '/auth/me')).statusCode).toBe(200);

      expect((await refresh(request)).json().code).toBe('REPLAY');
      expect((await refresh(signed(newDevice(), next.refreshToken))).json().code).toBe('DEVICE_SIGNATURE_INVALID');
      const skew = await refresh(signed(device, next.refreshToken, { timestamp: Date.now() - 10 * 60_000 }));
      expect(skew.statusCode).toBe(401);
      expect(skew.json()).toMatchObject({ code: 'CLOCK_SKEW', serverTime: expect.any(Number) });

      // Yuqoridagi rad etishlar sessiyani buzmaydi.
      expect((await refresh(signed(device, next.refreshToken))).statusCode).toBe(200);
    });

    it('mobil refresh token panel cookie yo\'lidan o\'tmaydi (qurilma imzosini chetlab bo\'lmaydi)', async () => {
      const { body } = await connected();
      const res = await post('/auth/refresh', undefined, { cookie: `parvoz_school_rt=${body.refreshToken}` });
      expect(res.statusCode).toBe(401);
      const session = await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: body.sessionId } });
      expect(session.revokedAt).toBeNull();
    });

    it('rotatsiya tuzatmasi: javob yo\'qolsa oldingi sir bilan qayta urinish ishlaydi; eskirgan sir — sessiya yopiladi', async () => {
      const { device, body } = await connected();
      const rt0 = body.refreshToken;
      const lost = await refresh(signed(device, rt0));
      expect(lost.statusCode).toBe(200); // javob telefonga yetmadi

      const retry = await refresh(signed(device, rt0));
      expect(retry.statusCode).toBe(200);
      const again = await refresh(signed(device, rt0));
      expect(again.statusCode).toBe(200);

      const confirmed = await refresh(signed(device, again.json().refreshToken));
      expect(confirmed.statusCode).toBe(200);

      // Endi rt0 na joriy, na oldingi — sessiya yopiladi.
      expect((await refresh(signed(device, rt0))).json().code).toBe('SESSION_REVOKED');
      expect((await refresh(signed(device, confirmed.json().refreshToken))).json().code).toBe('SESSION_REVOKED');
    });

    it('xodim o\'chirilsa — SESSION_REVOKED; maktab to\'xtatilsa — SCHOOL_SUSPENDED; vakolat tugasa — MOBILE_NO_ASSIGNMENT (sessiya qoladi)', async () => {
      const { staff, device, body } = await connected();
      let rt = body.refreshToken;
      const step = async () => {
        const res = await refresh(signed(device, rt));
        if (res.statusCode === 200) rt = res.json().refreshToken;
        return res;
      };

      await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: staff.id }, data: { endsOn: '2001-01-01' } });
      expect((await step()).json().code).toBe('MOBILE_NO_ASSIGNMENT');
      await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: staff.id }, data: { endsOn: null } });
      expect((await step()).statusCode).toBe(200);

      await t.prisma.school.update({ where: { id: schoolId }, data: { status: 'SUSPENDED' } });
      expect((await step()).json().code).toBe('SCHOOL_SUSPENDED');
      await t.prisma.school.update({ where: { id: schoolId }, data: { status: 'ACTIVE' } });
      expect((await step()).statusCode).toBe(200);

      await t.prisma.schoolStaff.update({ where: { id: staff.id }, data: { active: false } });
      expect((await step()).json().code).toBe('SESSION_REVOKED');
      expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: body.sessionId } })).revokedAt).not.toBeNull();
    });

    it('muddat 31-avgustdan oshmaydi; tugagan sessiya — SESSION_EXPIRED', async () => {
      const { device, body } = await connected();
      const cap = new Date(Date.now() + 60_000);
      await t.prisma.schoolStaffSession.update({ where: { id: body.sessionId }, data: { absoluteExpiresAt: cap, expiresAt: cap } });
      const res = await refresh(signed(device, body.refreshToken));
      expect(res.statusCode).toBe(200);
      expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: body.sessionId } })).expiresAt).toEqual(cap);

      await t.prisma.schoolStaffSession.update({ where: { id: body.sessionId }, data: { expiresAt: new Date(Date.now() - 1000) } });
      expect((await refresh(signed(device, res.json().refreshToken))).json().code).toBe('SESSION_EXPIRED');
    });

    it('vebda 2FA o\'chirilsa — telefon chiqariladi (ilova sessiyasi faqat 2FA bilan), panel sessiyasi qoladi', async () => {
      const { staff, secret, device, body } = await connected();
      const web = await webLogin(staff.id, 'ustoz', secret);
      const res = await t.app.inject({
        method: 'POST',
        url: '/api/school/auth/2fa/disable',
        headers: { authorization: `Bearer ${web.token}` },
        payload: { password: PASSWORD },
      });
      expect(res.statusCode).toBe(204);
      expect((await refresh(signed(device, body.refreshToken))).json().code).toBe('SESSION_REVOKED');
      expect((await call('GET', web.token, '/auth/me')).statusCode).toBe(200);
    });

    it('U52: 2FA siz ochilgan sessiya (QR) xodim rahbar qilinsa — refreshda yopiladi; 2FA bilan ochilgani — rahbar qobig\'i', async () => {
      const qr = await connected();
      await t.prisma.schoolStaffSession.update({ where: { id: qr.body.sessionId }, data: { mfaAt: null } });
      const totp = await connected('ustoz2');
      for (const id of [qr.staff.id, totp.staff.id]) await t.prisma.schoolStaff.update({ where: { id }, data: { role: 'ADMIN' } });

      expect((await refresh(signed(qr.device, qr.body.refreshToken))).json().code).toBe('SESSION_REVOKED');
      expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: qr.body.sessionId } })).revokedAt).not.toBeNull();
      const kept = await refresh(signed(totp.device, totp.body.refreshToken));
      expect(kept.statusCode).toBe(200);
      expect(kept.json().me.shells).toEqual(['TEACHER', 'LEADER']);
    });

    it('rol psixologga o\'zgarsa — telefon so\'rovlari 403 MOBILE_PANEL_ONLY', async () => {
      const { staff, body } = await connected();
      await t.prisma.schoolStaff.update({ where: { id: staff.id }, data: { role: 'PSYCHOLOGIST' } });
      expect((await call('GET', body.accessToken, '/auth/me')).json().code).toBe('MOBILE_PANEL_ONLY');
    });

    it('eski nonce\'lar tozalanadi, yangilari qoladi', async () => {
      const { device, body } = await connected();
      await refresh(signed(device, body.refreshToken, { nonce: 'yangi-nonce-0123456' }));
      await t.prisma.schoolMobileRefreshNonce.create({ data: { sessionId: body.sessionId, nonce: 'eski-nonce-01234567', createdAt: new Date(Date.now() - 3_600_000) } });
      expect(await t.app.get(MobileAuthService).purgeNonces()).toBe(1);
      expect((await t.prisma.schoolMobileRefreshNonce.findMany()).map((n) => n.nonce)).toEqual(['yangi-nonce-0123456']);
    });
  });

  describe('«Qurilmalarim» va «Ilovadan chiqarish» (U06)', () => {
    it('o\'z sessiyalari: ro\'yxat (sirsiz), boshqasini yopish, boshqa xodimning sessiyasi — 404', async () => {
      const { staff, secret, device, body } = await connected();
      const web = await webLogin(staff.id, 'ustoz', secret);
      const list = await call('GET', body.accessToken, '/auth/sessions');
      expect(list.statusCode).toBe(200);
      const items = list.json().items as Array<Record<string, unknown>>;
      expect(items).toHaveLength(2);
      expect(items.find((s) => s.id === body.sessionId)).toMatchObject({ channel: 'MOBILE', deviceName: 'Samsung A14', current: true });
      expect(items.find((s) => s.channel === 'WEB')).toMatchObject({ current: false });
      for (const item of items) expect(Object.keys(item).sort()).toEqual(['appVersion', 'channel', 'createdAt', 'current', 'deviceName', 'devicePlatform', 'id', 'lastUsedAt', 'userAgent']);

      const webId = items.find((s) => s.channel === 'WEB')!.id as string;
      expect((await call('DELETE', body.accessToken, `/auth/sessions/${webId}`)).statusCode).toBe(204);
      expect((await call('GET', web.token, '/auth/me')).statusCode).toBe(401);
      expect(await t.prisma.schoolAuditLog.count({ where: { action: 'auth.sessionRevoke' } })).toBe(1);

      const other = await login(t.app, 'direktor');
      const otherSession = await t.prisma.schoolStaffSession.findFirstOrThrow({ where: { staffId: directorId } });
      expect((await call('DELETE', body.accessToken, `/auth/sessions/${otherSession.id}`)).statusCode).toBe(404);
      expect((await call('GET', other.token, '/auth/me')).statusCode).toBe(200);

      // O'z joriy sessiyasini yopish — ilovadan chiqish.
      expect((await call('DELETE', body.accessToken, `/auth/sessions/${body.sessionId}`)).statusCode).toBe(204);
      expect((await call('GET', body.accessToken, '/auth/me')).statusCode).toBe(401);
      expect((await refresh(signed(device, body.refreshToken))).json().code).toBe('SESSION_REVOKED');
    });

    it('direktor va admin chiqaradi; admin direktorni chiqarolmaydi; o\'qituvchi — 403; boshqa maktab — 404', async () => {
      const { staff, secret, device, body } = await connected();
      await createStaff(t.prisma, schoolId, 'ADMIN', 'admin');
      const admin = await login(t.app, 'admin');
      const director = await login(t.app, 'direktor');
      const teacherWeb = await webLogin(staff.id, 'ustoz', secret);

      expect((await call('POST', teacherWeb.token, `/staff/${staff.id}/mobile-revoke`)).statusCode).toBe(403);
      expect((await call('POST', admin.token, `/staff/${directorId}/mobile-revoke`)).statusCode).toBe(403);
      expect((await call('POST', director.token, `/staff/${directorId}/mobile-revoke`)).json()).toEqual({ revoked: 0 });

      const res = await call('POST', admin.token, `/staff/${staff.id}/mobile-revoke`);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ revoked: 1 });
      expect((await refresh(signed(device, body.refreshToken))).json().code).toBe('SESSION_REVOKED');
      expect((await call('GET', teacherWeb.token, '/auth/me')).statusCode).toBe(200); // panel sessiyasi qoladi
      expect(await t.prisma.schoolAuditLog.count({ where: { action: 'staff.mobileRevoke', entityId: staff.id } })).toBe(1);

      const { director: foreign } = await createSchool(t.prisma, 'begona-maktab');
      expect((await call('POST', director.token, `/staff/${foreign.id}/mobile-revoke`)).statusCode).toBe(404);
    });
  });
});
