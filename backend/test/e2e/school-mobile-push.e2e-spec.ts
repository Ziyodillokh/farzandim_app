// TZ P17 (U06): «Parvoz Ustoz» xodim pushi — sessiyaga bog'langan FCM tokeni va tili; yopilgan sessiyaga faqat bir martalik
// tozalash xabari (STAFF_SESSION_WIPE, sessionId bilan); panel hisobini yaratish / o'chirish telefonga tegmaydi.

import { StaffPushService, STAFF_SESSION_WIPE } from '../../src/school/mobile/staff-push.service';
import { resetDb } from './db';
import { createSchool, login, LoggedIn } from './school-fixtures';
import { deviceBody, newDevice } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

describe('«Parvoz Ustoz» xodim pushi (P17)', () => {
  let t: TestApp;
  let schoolId: string;
  let classB: string;
  let director: LoggedIn;

  const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', token: string, url: string, payload?: object) =>
    t.app.inject({ method, url: `/api/school${url}`, headers: { authorization: `Bearer ${token}` }, payload });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    const { school } = await createSchool(t.prisma);
    schoolId = school.id;
    const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId } });
    classB = (await t.prisma.schoolClass.create({ data: { schoolId, grade: 8, letter: 'B', name: '8-B', shiftId: shift.id } })).id;
    director = await login(t.app, 'direktor');
  });

  afterAll(() => t.close());

  async function teacher() {
    const staff = await t.prisma.schoolStaff.create({ data: { schoolId, fullName: 'Rahimova Nigora', role: 'TEACHER' } });
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId, staffId: staff.id, classId: classB, subject: 'PHYSICS', startsOn: '2000-01-01' } });
    return staff;
  }

  /** Panel kod beradi, telefon ulanadi va FCM tokenini yozadi. */
  async function phone(staffId: string, pushToken: string, language?: string) {
    const code = (await call('POST', director.token, `/staff/${staffId}/app-code`)).json().code as string;
    const res = await t.app.inject({ method: 'POST', url: '/api/school/auth/mobile/activate', payload: { code, device: deviceBody(newDevice()) } });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { accessToken: string; sessionId: string };
    expect((await call('PUT', body.accessToken, '/auth/mobile/push-token', { token: pushToken, ...(language && { language }) })).statusCode).toBe(204);
    return body;
  }

  const wipes = () =>
    t.fcm.sent
      .filter((s) => s.payload.data?.type === STAFF_SESSION_WIPE)
      .map((s) => ({ tokens: s.tokens, sessionId: s.payload.data?.sessionId, dataOnly: s.payload.dataOnly }));

  it('token joriy sessiyaga, til xodimga yoziladi; sendToStaff — xodim tilida, faqat faol telefonga', async () => {
    const staff = await teacher();
    const { sessionId } = await phone(staff.id, 'fcm-token-1', 'ru');
    expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: sessionId } })).pushToken).toBe('fcm-token-1');
    expect((await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staff.id } })).language).toBe('ru');

    const sent = await t.app.get(StaffPushService).sendToStaff(staff.id, (lang) => ({ title: `title-${lang}`, body: 'x' }));
    expect(sent).toBe(1);
    expect(t.fcm.sent.at(-1)).toMatchObject({ tokens: ['fcm-token-1'], payload: { title: 'title-ru' } });
  });

  it('noto\'g\'ri tana — 400; panel (WEB) sessiyasi token yozolmaydi — 403', async () => {
    const staff = await teacher();
    const body = await phone(staff.id, 'fcm-token-1');
    expect((await call('PUT', body.accessToken, '/auth/mobile/push-token', {})).statusCode).toBe(400);
    expect((await call('PUT', body.accessToken, '/auth/mobile/push-token', { token: 'x', language: 'de' })).statusCode).toBe(400);
    const web = await call('PUT', director.token, '/auth/mobile/push-token', { token: 'web-token' });
    expect(web.statusCode).toBe(403);
    expect(web.json().code).toBe('MOBILE_ONLY');
  });

  it('«Ilovadan chiqarish» — eski telefonga bir martalik tozalash xabari (sessionId bilan), keyin token o\'chadi', async () => {
    const staff = await teacher();
    const { sessionId } = await phone(staff.id, 'fcm-token-1');
    t.fcm.reset();
    await call('POST', director.token, `/staff/${staff.id}/mobile-revoke`);
    expect(wipes()).toEqual([{ tokens: ['fcm-token-1'], sessionId, dataOnly: true }]);
    expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: sessionId } })).pushToken).toBeNull();

    // Takror chaqiruv — yangi xabar yo'q; yopilgan sessiyaga oddiy push ham ketmaydi.
    await call('POST', director.token, `/staff/${staff.id}/mobile-revoke`);
    expect(wipes()).toHaveLength(1);
    expect(await t.app.get(StaffPushService).sendToStaff(staff.id, () => ({ title: 'x', body: 'y' }))).toBe(0);
  });

  it('tiklash kodi va yangi telefon: eski telefon tozalanadi; o\'sha token qayta yozilsa eski sessiyadan olinadi', async () => {
    const staff = await teacher();
    const first = await phone(staff.id, 'fcm-token-1');
    t.fcm.reset();
    // Tiklash kodi berilishi bilan eski telefon chiqariladi va tozalanadi.
    const second = await phone(staff.id, 'fcm-token-1');
    expect(wipes()).toEqual([{ tokens: ['fcm-token-1'], sessionId: first.sessionId, dataOnly: true }]);
    const sessions = await t.prisma.schoolStaffSession.findMany({ where: { staffId: staff.id }, select: { id: true, pushToken: true } });
    expect(sessions.filter((s) => s.pushToken === 'fcm-token-1').map((s) => s.id)).toEqual([second.sessionId]);
  });

  it('faolsizlantirish va parolni tiklash telefonni tozalaydi; panel hisobini yaratish / o\'chirish telefonga tegmaydi', async () => {
    const staff = await teacher();
    const body = await phone(staff.id, 'fcm-token-1');
    t.fcm.reset();

    // Panel logini yaratish (parol tiklash emas) — telefon ishlayveradi.
    expect((await call('PUT', director.token, `/staff/${staff.id}/account`, { username: 'nigora', password: 'Vaqtinchalik-2026' })).statusCode).toBe(200);
    expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: body.sessionId } })).revokedAt).toBeNull();
    expect(wipes()).toEqual([]);

    // Panel hisobini o'chirish — telefon ishlayveradi.
    expect((await call('DELETE', director.token, `/staff/${staff.id}/account`)).statusCode).toBe(200);
    expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: body.sessionId } })).revokedAt).toBeNull();

    // Parolni tiklash (login bor edi) — barcha sessiyalar, telefon tozalanadi.
    await call('PUT', director.token, `/staff/${staff.id}/account`, { username: 'nigora', password: 'Vaqtinchalik-2026' });
    await call('PUT', director.token, `/staff/${staff.id}/account`, { username: 'nigora', password: 'Boshqa-parol-2026' });
    expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: body.sessionId } })).revokedAt).not.toBeNull();
    expect(wipes().map((w) => w.sessionId)).toEqual([body.sessionId]);

    // Faolsizlantirish — yangi ulangan telefon ham tozalanadi.
    const again = await phone(staff.id, 'fcm-token-2');
    t.fcm.reset();
    expect((await call('PATCH', director.token, `/staff/${staff.id}/active`, { active: false })).statusCode).toBe(200);
    expect(wipes()).toEqual([{ tokens: ['fcm-token-2'], sessionId: again.sessionId, dataOnly: true }]);
  });

  it('o\'z sessiyasini yopish (telefondan chiqish) ham tozalash xabarini yuboradi', async () => {
    const staff = await teacher();
    const body = await phone(staff.id, 'fcm-token-1');
    t.fcm.reset();
    expect((await call('DELETE', body.accessToken, `/auth/sessions/${body.sessionId}`)).statusCode).toBe(204);
    expect(wipes()).toEqual([{ tokens: ['fcm-token-1'], sessionId: body.sessionId, dataOnly: true }]);
  });
});
