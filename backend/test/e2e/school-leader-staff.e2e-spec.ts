// «Rahbar» telefonida «Xodimlar» (TZ R5, U58): kim ilovada / ulanmagan, xodim varag'i (vakolatlar — sinf, fan,
// rahbarlik), ilovadan chiqarish (telefon tozalanadi, U06), «Vaqtincha to'xtatish» sabab bilan (auditda), yangi xodim —
// rol + sinf / fan → QR ulanish kodi (72 soat, bir martalik). Telefondan faqat o'qituvchi va sinf rahbari; direktor —
// qo'shish / to'xtatish, admin — ro'yxat va chiqarish. Bitta o'qituvchining faollik sonlari YO'Q («Ustoz kafolati»).

import { ActivationService } from '../../src/school/mobile/activation.service';
import { resetDb } from './db';
import { at, DAY, mobileSessionFor, seedWorld, Session, setNow, staffSession, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { Device, newDevice, stepUpHeader } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

describe('«Rahbar»: «Xodimlar» (R5, U58)', () => {
  let t: TestApp;
  let w: World;
  let director: Session;
  let admin: Session;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    setNow(t, at(DAY, '09:00'));
    director = await leaderPhone(w.director.staffId);
    admin = await leaderPhone(w.admin.staffId);
  });

  afterAll(() => t.close());

  /** Rahbar telefoni qurilma kaliti bilan — qayta tasdiqli (U62) yo'llarga `X-Step-Up` imzosi qo'yiladi. */
  const devices = new Map<string, Device>();
  async function leaderPhone(staffId: string): Promise<Session> {
    const device = newDevice();
    const session = await mobileSessionFor(t, staffId, { mfa: true, devicePublicKey: device.publicKey });
    devices.set(session.token, device);
    return session;
  }
  const req = (s: Session, method: 'GET' | 'POST', url: string, payload?: object, signed = true) => {
    const device = devices.get(s.token);
    const path = `/api/school${url}`;
    const headers: Record<string, string> = { authorization: `Bearer ${s.token}` };
    if (signed && method === 'POST' && device && s.sessionId) headers['x-step-up'] = stepUpHeader(device, s.sessionId, method, path);
    return t.app.inject({ method, url: path, headers, ...(payload && { payload }) });
  };
  const ok = async (s: Session, method: 'GET' | 'POST', url: string, payload?: object, status = method === 'POST' ? 201 : 200) => {
    const res = await req(s, method, url, payload);
    expect(`${res.statusCode} ${res.body.slice(0, 160)}`).toMatch(new RegExp(`^${status} `));
    return res.json();
  };
  const PRIVATE_KEYS = ['phone', 'email', 'username', 'photo', 'totpEnabled', 'passwordHash', 'lastActiveAt', 'activity'];

  describe('ro\'yxat va xodim varag\'i', () => {
    it('kim ilovada, kim ulanmagan — butun maktab; maxfiy maydonlar yo\'q', async () => {
      await mobileSessionFor(t, w.teacher.staffId);
      const body = await ok(admin, 'GET', '/leader/staff');
      const byId = new Map(body.items.map((s: { id: string }) => [s.id, s]));
      expect(byId.get(w.teacher.staffId)).toMatchObject({ role: 'TEACHER', active: true, appConnected: true, classNames: ['8-B'] });
      expect(byId.get(w.homeroom.staffId)).toMatchObject({ role: 'HOMEROOM', appConnected: false, classNames: ['7-A'] });
      expect(body.summary).toMatchObject({ total: body.items.length, connected: 3 });
      for (const item of body.items) for (const key of PRIVATE_KEYS) expect(item).not.toHaveProperty(key);
    });

    it('xodim varag\'i: vakolatlar (dars yuklamasi fan bilan, rahbarlik); faollik sonlari yo\'q (Ustoz kafolati)', async () => {
      await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { subject: 'MATH' } });
      const teacher = await ok(director, 'GET', `/leader/staff/${w.teacher.staffId}`);
      expect(teacher).toMatchObject({
        id: w.teacher.staffId,
        role: 'TEACHER',
        active: true,
        appConnected: false,
        suspension: null,
        homeroomClasses: [],
        teaching: [{ classId: w.classB, className: '8-B', subject: 'MATH' }],
      });
      for (const key of PRIVATE_KEYS) expect(teacher).not.toHaveProperty(key);

      const homeroom = await ok(admin, 'GET', `/leader/staff/${w.homeroom.staffId}`);
      expect(homeroom).toMatchObject({ homeroomClasses: [{ id: w.classA, name: '7-A' }], teaching: [] });

      const other = await seedWorld(t, 'boshqa-maktab');
      expect((await req(director, 'GET', `/leader/staff/${other.teacher.staffId}`)).statusCode).toBe(404);
    });
  });

  describe('«Vaqtincha to\'xtatish» (faqat direktor, sabab bilan)', () => {
    it('to\'xtatish: telefon sessiyalari yopiladi, sabab varaqda va auditda; qayta faollashtirish sababni tozalaydi', async () => {
      const teacherPhone = await mobileSessionFor(t, w.teacher.staffId);
      const res = await ok(director, 'POST', `/leader/staff/${w.teacher.staffId}/suspend`, { reason: 'Ta\'til (2 hafta)' }, 200);
      expect(res).toMatchObject({ active: false, suspension: { reason: 'Ta\'til (2 hafta)' } });
      expect((await schoolReq(t, teacherPhone, 'GET', '/auth/me')).statusCode).toBe(401);
      expect(await t.prisma.schoolStaffSession.count({ where: { staffId: w.teacher.staffId, revokedAt: null } })).toBe(0);
      const audit = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { action: 'staff.deactivate', entityId: w.teacher.staffId } });
      expect(audit.params).toMatchObject({ reason: 'Ta\'til (2 hafta)' });

      const card = await ok(director, 'GET', `/leader/staff/${w.teacher.staffId}`);
      expect(card).toMatchObject({ active: false, suspension: { reason: 'Ta\'til (2 hafta)', at: expect.any(String) } });
      // Sabab matni (erkin, shaxsiy bo'lishi mumkin) — faqat direktorga; admin faqat to'xtatilganini ko'radi.
      const adminCard = await ok(admin, 'GET', `/leader/staff/${w.teacher.staffId}`);
      expect(adminCard.suspension).toEqual({ reason: null, at: card.suspension.at });

      // Sabab faqat faol → faolsiz o'tishda yoziladi: panel yana «faolsiz» qilsa ham, telefon qayta to'xtatsa ham — saqlanadi.
      await schoolReq(t, w.director, 'PATCH', `/staff/${w.teacher.staffId}/active`, { active: false });
      await req(director, 'POST', `/leader/staff/${w.teacher.staffId}/suspend`, { reason: 'Boshqa sabab' });
      expect((await ok(director, 'GET', `/leader/staff/${w.teacher.staffId}`)).suspension).toEqual(card.suspension);

      const resumed = await ok(director, 'POST', `/leader/staff/${w.teacher.staffId}/resume`, {}, 200);
      expect(resumed).toMatchObject({ active: true, suspension: null });
    });

    it('telefondan faqat o\'qituvchi, sinf rahbari, navbatchi, buxgalter: direktor / admin / zavuch / psixolog — 403 (panel); anonim — 404', async () => {
      const zavuch = await staffSession(t, w.schoolId, 'ACADEMIC_DEPUTY', 'zavuch');
      for (const s of [w.admin, w.psych, zavuch]) {
        expect((await req(director, 'POST', `/leader/staff/${s.staffId}/suspend`, { reason: 'Sabab' })).statusCode).toBe(403);
        expect((await req(director, 'POST', `/leader/staff/${s.staffId}/resume`, {})).statusCode).toBe(403);
      }
      expect((await ok(director, 'POST', `/leader/staff/${w.duty.staffId}/suspend`, { reason: 'Sabab' }, 200)).active).toBe(false);
      await t.prisma.schoolStaff.update({ where: { id: w.homeroom.staffId }, data: { anonymizedAt: new Date(), active: false } });
      expect((await req(director, 'POST', `/leader/staff/${w.homeroom.staffId}/suspend`, { reason: 'Sabab' })).statusCode).toBe(404);
      expect(await t.prisma.schoolStaff.count({ where: { active: true, id: { in: [w.admin.staffId, w.psych.staffId, zavuch.staffId] } } })).toBe(3);
    });

    it('qayta tasdiqsiz (imzosiz) to\'xtatish, chiqarish va yangi xodim — 403 STEP_UP_REQUIRED, hech narsa o\'zgarmaydi', async () => {
      const unsigned = [
        ['/leader/staff/' + w.teacher.staffId + '/suspend', { reason: 'Sabab' }],
        ['/staff/' + w.teacher.staffId + '/mobile-revoke', {}],
        ['/leader/staff', { fullName: 'X', position: 'Y', phone: '+998 90 111 22 33', role: 'TEACHER', classIds: [w.classA] }],
      ] as const;
      for (const [url, body] of unsigned) {
        expect((await req(director, 'POST', url, body, false)).json()).toMatchObject({ code: 'STEP_UP_REQUIRED' });
      }
      expect(await t.prisma.schoolStaff.count({ where: { id: w.teacher.staffId, active: true } })).toBe(1);
      expect(await t.prisma.schoolStaff.count({ where: { fullName: 'X' } })).toBe(0);
    });

    it('sababsiz — 400; admin — 403; direktor o\'zini — 403 (rahbar roli telefondan to\'xtatilmaydi)', async () => {
      expect((await req(director, 'POST', `/leader/staff/${w.teacher.staffId}/suspend`, { reason: ' ' })).json()).toMatchObject({ code: 'VALIDATION' });
      expect((await req(admin, 'POST', `/leader/staff/${w.teacher.staffId}/suspend`, { reason: 'Sabab' })).statusCode).toBe(403);
      expect((await req(director, 'POST', `/leader/staff/${w.director.staffId}/suspend`, { reason: 'Sabab' })).statusCode).toBe(403);
      expect(await t.prisma.schoolStaff.count({ where: { id: w.teacher.staffId, active: true } })).toBe(1);
    });
  });

  describe('ilovadan chiqarish va QR taklif', () => {
    it('admin o\'qituvchini chiqaradi (telefon sessiyasi yopiladi), direktorni — yo\'q; ulanish kodi qayta beriladi', async () => {
      await mobileSessionFor(t, w.teacher.staffId);
      expect(await ok(admin, 'POST', `/staff/${w.teacher.staffId}/mobile-revoke`, {}, 200)).toEqual({ revoked: 1 });
      expect((await req(admin, 'POST', `/staff/${w.director.staffId}/mobile-revoke`, {})).statusCode).toBe(403);

      const code = await ok(admin, 'POST', `/staff/${w.teacher.staffId}/app-code`);
      expect(code).toMatchObject({ code: expect.any(String), qrPayload: expect.any(String), staff: { id: w.teacher.staffId } });
    });
  });

  describe('yangi xodim (faqat direktor): rol + sinf / fan → QR', () => {
    const input = (extra: object = {}) => ({ fullName: 'Yangi Ustoz', position: 'Matematika o\'qituvchisi', phone: '+998 90 111 22 33', role: 'TEACHER', classIds: [], ...extra });

    it('o\'qituvchi: fan bilan dars yuklamasi va 72 soatlik bir martalik ulanish kodi', async () => {
      const body = await ok(director, 'POST', '/leader/staff', input({ classIds: [w.classA], subject: 'MATH' }));
      expect(body.staff).toMatchObject({ fullName: 'Yangi Ustoz', role: 'TEACHER', active: true });
      expect(body.activation).toMatchObject({ kind: 'FIRST', code: expect.any(String), qrPayload: expect.any(String) });
      const hours = (Date.parse(body.activation.expiresAt) - Date.now()) / 3_600_000;
      expect(hours).toBeGreaterThan(71);
      expect(hours).toBeLessThanOrEqual(72);
      const assignments = await t.prisma.schoolTeachingAssignment.findMany({ where: { staffId: body.staff.id } });
      expect(assignments.map((a) => [a.classId, a.subject])).toEqual([[w.classA, 'MATH']]);
      const audit = await t.prisma.schoolAuditLog.findMany({ where: { entityId: body.staff.id }, orderBy: { at: 'asc' } });
      expect(audit.map((a) => a.action)).toEqual(['staff.create', 'staff.appCode']);
    });

    it('sinf rahbari: boshqa rahbari bor sinf jimgina olinmaydi — 409; boshqa maktab sinfi — 400; sinf rahbariga fan — 400', async () => {
      const other = await seedWorld(t, 'boshqa-maktab');
      const own = () => t.prisma.schoolStaff.count({ where: { schoolId: w.schoolId } });
      const before = await own();
      const taken = await req(director, 'POST', '/leader/staff', input({ role: 'HOMEROOM', classIds: [w.classA], position: 'Sinf rahbari' }));
      expect(taken.statusCode).toBe(409);
      expect((await t.prisma.schoolClass.findUniqueOrThrow({ where: { id: w.classA } })).homeroomStaffId).toBe(w.homeroom.staffId);
      expect((await req(director, 'POST', '/leader/staff', input({ classIds: [other.classA] }))).statusCode).toBe(400);
      const cls = await t.prisma.schoolClass.create({ data: { schoolId: w.schoolId, grade: 10, letter: 'G', name: '10-G', shiftId: w.shiftId } });
      expect((await req(director, 'POST', '/leader/staff', input({ role: 'HOMEROOM', classIds: [cls.id], subject: 'MATH' }))).json()).toMatchObject({
        code: 'VALIDATION',
        message: 'subject: LEADER_SUBJECT_TEACHER_ONLY',
      });
      expect(await own()).toBe(before);
    });

    it('ulanish kodi berilmasa ham yaratilgan xodim qaytadi (`activation: null`) — kod keyin `/staff/:id/app-code` bilan', async () => {
      const issue = jest.spyOn(t.app.get(ActivationService), 'issue').mockRejectedValueOnce(new Error('kod xizmati ishlamadi'));
      try {
        const body = await ok(director, 'POST', '/leader/staff', input({ classIds: [w.classA] }));
        expect(body).toMatchObject({ staff: { fullName: 'Yangi Ustoz', role: 'TEACHER' }, activation: null });
        const code = await ok(director, 'POST', `/staff/${body.staff.id}/app-code`);
        expect(code).toMatchObject({ kind: 'FIRST', staff: { id: body.staff.id } });
      } finally {
        issue.mockRestore();
      }
    });

    it('sinf rahbari: sinfi bilan', async () => {
      const cls = await t.prisma.schoolClass.create({ data: { schoolId: w.schoolId, grade: 9, letter: 'V', name: '9-V', shiftId: w.shiftId } });
      const body = await ok(director, 'POST', '/leader/staff', input({ role: 'HOMEROOM', classIds: [cls.id], position: 'Sinf rahbari' }));
      expect((await t.prisma.schoolClass.findUniqueOrThrow({ where: { id: cls.id } })).homeroomStaffId).toBe(body.staff.id);
    });

    it('boshqa rollar — panel orqali (400 aniq sabab); sinfsiz — 400; admin — 403; hech narsa yaratilmaydi', async () => {
      const before = await t.prisma.schoolStaff.count();
      for (const role of ['DIRECTOR', 'ADMIN', 'ACADEMIC_DEPUTY', 'PSYCHOLOGIST', 'DUTY', 'ACCOUNTANT']) {
        const res = await req(director, 'POST', '/leader/staff', input({ role, classIds: [w.classA] }));
        expect(res.json()).toMatchObject({ code: 'VALIDATION', message: 'role: LEADER_ROLE_PANEL_ONLY' });
      }
      expect((await req(director, 'POST', '/leader/staff', input())).json()).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('classIds') });
      expect((await req(director, 'POST', '/leader/staff', input({ classIds: [w.classA], subject: 'NOPE' }))).json()).toMatchObject({ code: 'VALIDATION' });
      expect((await req(admin, 'POST', '/leader/staff', input({ classIds: [w.classA] }))).statusCode).toBe(403);
      expect(await t.prisma.schoolStaff.count()).toBe(before);
    });
  });

  it('o\'qituvchi telefoniga rahbar «Xodimlar» yo\'llari yopiq', async () => {
    const homeroomPhone = await mobileSessionFor(t, w.homeroom.staffId);
    for (const [method, url] of [
      ['GET', '/leader/staff'],
      ['GET', `/leader/staff/${w.teacher.staffId}`],
      ['POST', `/leader/staff/${w.teacher.staffId}/suspend`],
      ['POST', `/staff/${w.teacher.staffId}/mobile-revoke`],
    ] as const) {
      expect((await req(homeroomPhone, method, url, {})).json()).toMatchObject({ code: 'MOBILE_LEADER_ONLY' });
    }
  });
});
