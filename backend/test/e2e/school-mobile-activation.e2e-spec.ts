// TZ P12 (U01): «Ilovaga ulash» — panel bergan bir martalik kod (QR yoki 10 belgi) bilan ulanish. 72 / 24 soat, bir
// martalik, 5 urinish, yangi kod eskisini bekor qiladi, tiklash eski telefonni chiqaradi; parolsiz o'qituvchi ham ulanadi.
// Ilovada 2FA yo'q (egasi qarori 2026-12-11): rahbar ham kodning o'zi bilan ulanadi; direktor kodini faqat o'zi oladi.

import { SchoolTotpService } from '../../src/school/auth/school-totp.service';
import { ActivationService, MAX_ACTIVATION_ATTEMPTS } from '../../src/school/mobile/activation.service';
import { resetDb } from './db';
import { createSchool, createStaff, login, LoggedIn } from './school-fixtures';
import { deviceBody, newDevice, signedRefresh } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

const HOUR = 3_600_000;

describe('«Ilovaga ulash» — ulanish kodlari (P12)', () => {
  let t: TestApp;
  let schoolId: string;
  let directorId: string;
  let classB: string;
  let director: LoggedIn;

  const call = (method: 'GET' | 'POST', token: string, url: string) =>
    t.app.inject({ method, url: `/api/school${url}`, headers: { authorization: `Bearer ${token}` } });
  const issue = (token: string, staffId: string) => call('POST', token, `/staff/${staffId}/app-code`);
  /** Har testga o'z IP manzili: ulanish limiti (IP bo'yicha, 10 daqiqada 30 ta) throttler xotirasida testlar orasida yig'ilmasin. */
  let testNo = 0;
  let clientIp = '';
  const activate = (code: string, device = newDevice(), totp?: string) =>
    t.app.inject({
      method: 'POST',
      url: '/api/school/auth/mobile/activate',
      remoteAddress: clientIp,
      payload: { code, device: deviceBody(device), ...(totp && { totp }) },
    });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    clientIp = `10.20.0.${++testNo}`;
    await resetDb(t.prisma);
    const { school, director: d } = await createSchool(t.prisma);
    schoolId = school.id;
    directorId = d.id;
    const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId } });
    classB = (await t.prisma.schoolClass.create({ data: { schoolId, grade: 8, letter: 'B', name: '8-B', shiftId: shift.id } })).id;
    director = await login(t.app, 'direktor');
  });

  afterAll(() => t.close());

  /** Panel hisobi YO'Q fan o'qituvchisi (faqat ilova orqali ishlaydi). */
  async function teacherWithoutAccount(fullName = 'Rahimova Nigora') {
    const staff = await t.prisma.schoolStaff.create({ data: { schoolId, fullName, role: 'TEACHER', position: 'Fizika o\'qituvchisi' } });
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId, staffId: staff.id, classId: classB, subject: 'PHYSICS', startsOn: '2000-01-01' } });
    return staff;
  }

  async function issued(staffId: string) {
    const res = await issue(director.token, staffId);
    expect(res.statusCode).toBe(201);
    return res.json() as { code: string; qrPayload: string; kind: 'FIRST' | 'RESET'; expiresAt: string; staff: { id: string; fullName: string }; school: { name: string; code: string } };
  }

  it('kod beriladi (bazada faqat xesh), ilova kod bilan ulanadi — parolsiz o\'qituvchi ham', async () => {
    const teacher = await teacherWithoutAccount();
    const before = Date.now();
    const view = await issued(teacher.id);
    expect(view.code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{3}-[0-9A-HJKMNP-TV-Z]{3}$/);
    expect(view.qrPayload).toBe(`parvozustoz://activate?code=${view.code.replace(/-/g, '')}`);
    expect(view).toMatchObject({ kind: 'FIRST', staff: { id: teacher.id, fullName: 'Rahimova Nigora' }, school: { code: 'test-school' } });
    expect(new Date(view.expiresAt).getTime() - before).toBeGreaterThanOrEqual(72 * HOUR - 60_000);
    expect(new Date(view.expiresAt).getTime() - before).toBeLessThanOrEqual(72 * HOUR + 60_000);

    const row = await t.prisma.schoolStaffActivationCode.findFirstOrThrow({ where: { staffId: teacher.id } });
    expect(row.secretHash).not.toContain(view.code.replace(/-/g, '').slice(4));
    expect(JSON.stringify(row)).not.toContain(view.code.replace(/-/g, ''));
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'staff.appCode', entityId: teacher.id } })).toBe(1);

    // Kichik harf va bo'sh joy bilan qo'lda kiritilgan kod ham qabul qilinadi.
    const device = newDevice();
    const res = await activate(view.code.toLowerCase().replace(/-/g, ' '), device);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.me).toMatchObject({ scope: 'OWN_CLASS', staff: { id: teacher.id }, classes: [{ id: classB }] });
    expect((await call('GET', body.accessToken, '/auth/me')).statusCode).toBe(200);
    expect((await t.app.inject({ method: 'POST', url: '/api/school/auth/mobile/refresh', payload: signedRefresh(device, body.refreshToken) })).statusCode).toBe(200);
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'auth.mobileActivate', actorId: teacher.id } })).toBe(1);

    // Bir martalik.
    expect((await activate(view.code)).json().code).toBe('ACTIVATION_USED');
  });

  it('QR havolasining o\'zi ham qabul qilinadi; noma\'lum yoki buzuq kod — ACTIVATION_INVALID; buzuq kalit — 400', async () => {
    const view = await issued((await teacherWithoutAccount()).id);
    expect((await activate('ZZZZ-ZZZ-ZZZ')).json().code).toBe('ACTIVATION_INVALID');
    expect((await activate('bu-kod-emas')).json().code).toBe('ACTIVATION_INVALID');
    const badKey = await t.app.inject({ method: 'POST', url: '/api/school/auth/mobile/activate', payload: { code: view.code, device: { ...deviceBody(newDevice()), publicKey: 'kalit-emas' } } });
    expect(badKey.statusCode).toBe(400);
    expect((await activate(view.qrPayload)).statusCode).toBe(200);
  });

  it('5 ta xato urinishdan keyin to\'g\'ri kod ham o\'tmaydi (ACTIVATION_LOCKED)', async () => {
    const view = await issued((await teacherWithoutAccount()).id);
    const plain = view.code.replace(/-/g, '');
    const wrong = `${plain.slice(0, -1)}${plain.endsWith('0') ? '1' : '0'}`; // xuddi shu kod (lookup), sir bitta belgi farqli
    const codes: string[] = [];
    for (let i = 0; i < MAX_ACTIVATION_ATTEMPTS; i++) codes.push((await activate(wrong)).json().code);
    expect(codes).toEqual([...Array(MAX_ACTIVATION_ATTEMPTS - 1).fill('ACTIVATION_INVALID'), 'ACTIVATION_LOCKED']);
    expect((await activate(view.code)).json().code).toBe('ACTIVATION_LOCKED');
    expect(await t.prisma.schoolStaffSession.count({ where: { channel: 'MOBILE' } })).toBe(0);
  });

  it('parallel taxminlar ham 5 ta urinishdan oshmaydi; parallel ikki «Kod yaratish» — bitta jonli kod', async () => {
    const teacher = await teacherWithoutAccount();
    const view = await issued(teacher.id);
    const plain = view.code.replace(/-/g, '');
    const wrong = `${plain.slice(0, -1)}${plain.endsWith('0') ? '1' : '0'}`;
    const results = await Promise.all(Array.from({ length: 8 }, () => activate(wrong)));
    expect(results.every((r) => r.statusCode === 401)).toBe(true);
    expect((await t.prisma.schoolStaffActivationCode.findFirstOrThrow({ where: { staffId: teacher.id, revokedAt: null } })).attempts).toBe(MAX_ACTIVATION_ATTEMPTS);
    expect((await activate(view.code)).json().code).toBe('ACTIVATION_LOCKED');

    const both = await Promise.all([issue(director.token, teacher.id), issue(director.token, teacher.id)]);
    expect(both.map((r) => r.statusCode)).toEqual([201, 201]);
    expect(await t.prisma.schoolStaffActivationCode.count({ where: { staffId: teacher.id, usedAt: null, revokedAt: null } })).toBe(1);
  });

  it('muddati o\'tgan kod — ACTIVATION_EXPIRED; yangi kod eskisini bekor qiladi', async () => {
    const teacher = await teacherWithoutAccount();
    const first = await issued(teacher.id);
    const second = await issued(teacher.id);
    expect((await activate(first.code)).json().code).toBe('ACTIVATION_USED');
    await t.prisma.schoolStaffActivationCode.updateMany({ where: { staffId: teacher.id, revokedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await activate(second.code)).json().code).toBe('ACTIVATION_EXPIRED');
  });

  it('tiklash kodi: 24 soat va eski telefon darhol chiqariladi', async () => {
    const teacher = await teacherWithoutAccount();
    const device = newDevice();
    const connectedRes = await activate((await issued(teacher.id)).code, device);
    const old = connectedRes.json();

    const reset = await issued(teacher.id);
    expect(reset.kind).toBe('RESET');
    expect(new Date(reset.expiresAt).getTime() - Date.now()).toBeLessThanOrEqual(24 * HOUR + 60_000);
    const refresh = await t.app.inject({ method: 'POST', url: '/api/school/auth/mobile/refresh', payload: signedRefresh(device, old.refreshToken) });
    expect(refresh.json().code).toBe('SESSION_REVOKED');

    expect((await activate(reset.code)).statusCode).toBe(200);
  });

  it('ruxsatlar: o\'qituvchi — 403; admin direktorga — 403 DIRECTOR_CODE_SELF_ONLY; psixolog / vakolatsiz / nofaol — 409 sababi bilan; boshqa maktab — 404', async () => {
    const withAccount = await createStaff(t.prisma, schoolId, 'TEACHER', 'ustoz', [classB]);
    await createStaff(t.prisma, schoolId, 'ADMIN', 'admin');
    const teacherWeb = await login(t.app, 'ustoz');
    const admin = await login(t.app, 'admin');

    expect((await issue(teacherWeb.token, withAccount.id)).statusCode).toBe(403);
    expect((await issue(admin.token, directorId)).json()).toMatchObject({ statusCode: 403, code: 'DIRECTOR_CODE_SELF_ONLY' });
    expect((await issue(admin.token, withAccount.id)).statusCode).toBe(201);

    const psych = await createStaff(t.prisma, schoolId, 'PSYCHOLOGIST', 'psixolog');
    expect((await issue(director.token, psych.id)).json()).toMatchObject({ statusCode: 409, code: 'MOBILE_PANEL_ONLY' });
    const idle = await createStaff(t.prisma, schoolId, 'TEACHER', 'yuklamasiz');
    expect((await issue(director.token, idle.id)).json()).toMatchObject({ statusCode: 409, code: 'MOBILE_NO_ASSIGNMENT' });
    await t.prisma.schoolStaff.update({ where: { id: withAccount.id }, data: { active: false } });
    expect((await issue(director.token, withAccount.id)).json()).toMatchObject({ statusCode: 409, code: 'STAFF_INACTIVE' });

    const { director: foreign } = await createSchool(t.prisma, 'begona-maktab');
    expect((await issue(director.token, foreign.id)).statusCode).toBe(404);
  });

  it('ulangandan keyin vakolat yo\'qolsa kod ishlamaydi; vaqtinchalik parolli o\'qituvchi telefonda ishlaydi', async () => {
    const teacher = await teacherWithoutAccount();
    const view = await issued(teacher.id);
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: teacher.id }, data: { endsOn: '2001-01-01' } });
    expect((await activate(view.code)).json().code).toBe('MOBILE_NO_ASSIGNMENT');
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: teacher.id }, data: { endsOn: null } });

    // Kod ishlatilmadi — vakolat qaytgach o'sha kod bilan ulanadi. Panel paroli vaqtinchalik bo'lsa ham telefon ishlaydi.
    await t.prisma.schoolStaff.update({ where: { id: teacher.id }, data: { mustChangePassword: true } });
    const res = await activate(view.code);
    expect(res.statusCode).toBe(200);
    expect((await call('GET', res.json().accessToken, '/auth/sessions')).statusCode).toBe(200);
  });

  it('xodimlar ro\'yxatida faqat «ilovaga ulangan» belgisi (faollik ko\'rinmaydi)', async () => {
    const teacher = await teacherWithoutAccount();
    const row = async () => {
      const res = await call('GET', director.token, '/staff?limit=100');
      return (res.json().items as Array<Record<string, unknown>>).find((s) => s.id === teacher.id)!;
    };
    expect((await row()).appConnected).toBe(false);
    await activate((await issued(teacher.id)).code);
    const connectedRow = await row();
    expect(connectedRow.appConnected).toBe(true);
    expect(Object.keys(connectedRow)).not.toEqual(expect.arrayContaining(['lastUsedAt']));

    await call('POST', director.token, `/staff/${teacher.id}/mobile-revoke`);
    expect((await row()).appConnected).toBe(false);
  });

  it('U52: rahbarga kod 2FA siz ham beriladi, ulanishda TOTP so\'ralmaydi — kodning o\'zi bilan rahbar sessiyasi, rahbar yo\'li ochiq', async () => {
    const admin = await createStaff(t.prisma, schoolId, 'ADMIN', 'admin');
    expect(admin.totpEnabled).toBe(false);
    const view = await issued(admin.id);

    const res = await activate(view.code);
    expect(res.statusCode).toBe(200);
    expect(res.json().me).toMatchObject({ shells: ['LEADER'] });
    expect(res.json().me.permissions).toContain('attendance.mark');
    expect(res.json().me.permissions).not.toContain('payments.manage');
    expect((await t.prisma.schoolStaffActivationCode.findFirstOrThrow({ where: { staffId: admin.id } })).attempts).toBe(1);
    expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: res.json().sessionId } })).mfaAt).toBeNull();

    // Rahbar yo'li (`@MobileAllowed('leader')`) — 2FA belgisisiz sessiyaga ham ochiq.
    const staffList = await call('GET', res.json().accessToken, '/leader/staff');
    expect(staffList.statusCode).toBe(200);
    expect((staffList.json().items as Array<{ id: string }>).some((s) => s.id === admin.id)).toBe(true);
  });

  it('U52: vebda 2FA yoqilgan rahbar ham TOTP siz ulanadi; eski ilova `totp` yuborsa — e\'tiborsiz, xato hisobiga tushmaydi', async () => {
    const admin = await createStaff(t.prisma, schoolId, 'ADMIN', 'admin');
    await t.app.get(SchoolTotpService).createSecret(admin.id);
    await t.prisma.schoolStaff.update({ where: { id: admin.id }, data: { totpEnabled: true } });

    const res = await activate((await issued(admin.id)).code, newDevice(), '000000');
    expect(res.statusCode).toBe(200);
    expect(res.json().me.shells).toEqual(['LEADER']);
    expect(await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: admin.id } })).toMatchObject({ failedLogins: 0, lockedUntil: null });
  });

  it('direktor kodi — faqat o\'zi: panelda o\'ziga kod oladi va ilovada rahbar bo\'ladi; admin va boshqa direktor — 403 DIRECTOR_CODE_SELF_ONLY, kod yaratilmaydi', async () => {
    await createStaff(t.prisma, schoolId, 'ADMIN', 'admin');
    await createStaff(t.prisma, schoolId, 'DIRECTOR', 'direktor2');
    const admin = await login(t.app, 'admin');
    const otherDirector = await login(t.app, 'direktor2');

    for (const actor of [admin, otherDirector]) {
      const denied = await issue(actor.token, directorId);
      expect(denied.statusCode).toBe(403);
      expect(denied.json()).toMatchObject({ code: 'DIRECTOR_CODE_SELF_ONLY', message: 'Only the director can issue their own app code' });
    }
    expect(await t.prisma.schoolStaffActivationCode.count({ where: { staffId: directorId } })).toBe(0);

    // O'zi — panelda (2FA bilan kirgan) o'z qatoridan.
    const view = await issued(directorId);
    expect(view.staff.id).toBe(directorId);
    const res = await activate(view.code);
    expect(res.statusCode).toBe(200);
    expect(res.json().me).toMatchObject({ shells: ['LEADER'], staff: { id: directorId } });
    expect(res.json().me.permissions).toContain('payments.manage');
    expect((await call('GET', res.json().accessToken, '/leader/staff')).statusCode).toBe(200);
  });

  it('30 kundan eski kodlar tozalanadi', async () => {
    const teacher = await teacherWithoutAccount();
    await issued(teacher.id);
    await t.prisma.schoolStaffActivationCode.updateMany({ data: { createdAt: new Date(Date.now() - 31 * 24 * HOUR) } });
    await issued(teacher.id);
    expect(await t.app.get(ActivationService).purgeOld()).toBe(1);
    expect(await t.prisma.schoolStaffActivationCode.count()).toBe(1);
  });
});
