// TZ U60, U61 (R6): rahbar telefoni — to'lovlar va hisobotlar. Ruxsat matritsasi `school-leader-mobile.e2e-spec.ts` da
// (LEADER_PROBES); bu yerda — telefon ko'rinishi (kalit, tarix, oldin/keyin yo'q), boshqa maktab cheki, to'lov tasdig'i
// (javob + yangi sana, jurnalda MOBILE), hisobot davrlari va kayfiyat faqat umumiy.

import { findNeverOnMobileKey } from '../../src/school/auth/mobile-response.interceptor';
import { resetDb } from './db';
import { at, DAY, mobileSessionFor, seedWorld, Session, setNow, staffCall, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createSchool } from './school-fixtures';
import { RECEIPT_BYTES, seedVerification, stubReceiptObject } from './school-leader-fixtures';
import { Device, newDevice, stepUpHeader } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

describe("Rahbar telefoni — to'lovlar va hisobotlar (R6, TZ U60–U61)", () => {
  let t: TestApp;
  let w: World;
  let director: Session;
  let directorDevice: Device;
  let admin: Session;

  const get = (s: Session, url: string) => schoolReq(t, s, 'GET', url);
  /** Direktor telefonidan, qayta tasdiq imzosi bilan (TZ U62 — to'lov tasdig'i). */
  const confirmed = (url: string, payload?: object) =>
    t.app.inject({
      method: 'POST',
      url: `/api/school${url}`,
      headers: { authorization: `Bearer ${director.token}`, 'x-step-up': stepUpHeader(directorDevice, director.sessionId!, 'POST', `/api/school${url}`) },
      ...(payload && { payload }),
    });

  beforeAll(async () => {
    t = await createTestApp();
    stubReceiptObject(t);
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    setNow(t, at(DAY, '09:00'));
    directorDevice = newDevice();
    director = await mobileSessionFor(t, w.director.staffId, { mfa: true, devicePublicKey: directorDevice.publicKey });
    admin = await mobileSessionFor(t, w.admin.staffId, { mfa: true });
  });

  afterAll(() => t.close());

  describe("To'lovlar (U60)", () => {
    it("ko'rinish: summa, tarix, kim qilgani, saqlash kaliti va imzoli havola yo'q", async () => {
      const id = await seedVerification(t, w);
      const list = (await get(admin, '/leader/payments')).json();
      const verifications = (await get(admin, '/leader/payments/verifications')).json();
      for (const body of [list, verifications, (await get(admin, '/leader/payments/summary')).json()]) {
        expect(findNeverOnMobileKey(body)).toBeNull();
        expect(JSON.stringify(body)).not.toMatch(/history|byStaffId|receiptUrl|receiptKey|receipts\/|amount|sig=/);
      }
      expect(verifications).toMatchObject({ counts: { ALL: 1, OPEN: 1 }, items: [{ id, status: 'OPEN', hasReceipt: true, message: "To'ladim, tekshiring" }] });
      expect(list.items[0]).toMatchObject({ overdue: true, openVerifications: 1, linked: true });
    });

    it("chek rasmi — Bearer bilan oqim; chek yo'q yoki boshqa maktabniki — 404", async () => {
      const id = await seedVerification(t, w);
      const img = await get(admin, `/leader/payments/verifications/${id}/receipt`);
      expect(img.statusCode).toBe(200);
      expect(img.headers['content-type']).toBe('image/jpeg');
      expect(img.headers['x-content-type-options']).toBe('nosniff');
      expect(img.rawPayload.equals(RECEIPT_BYTES)).toBe(true);

      await seedVerification(t, w, { receipt: false });
      expect((await get(admin, `/leader/payments/verifications/${id}/receipt`)).statusCode).toBe(404);

      const other = await createSchool(t.prisma, 'begona-maktab');
      const guardian = await t.prisma.schoolGuardian.create({ data: { schoolId: other.school.id, fullName: 'Begona', phone: '+998 90 999 99 99', relation: 'MOTHER' } });
      const payment = await t.prisma.schoolPaymentReminder.create({ data: { schoolId: other.school.id, guardianId: guardian.id, studentIds: [], nextDate: '2026-10-01' } });
      const foreign = await t.prisma.schoolVerificationRequest.create({
        data: { schoolId: other.school.id, guardianId: guardian.id, paymentReminderId: payment.id, message: 'x', receiptKey: 'receipts/x.jpg', receiptType: 'image/jpeg', receiptSize: 3 },
      });
      expect((await get(director, `/leader/payments/verifications/${foreign.id}/receipt`)).statusCode).toBe(404);
      expect((await confirmed(`/leader/payments/verifications/${foreign.id}/answer`, { text: 'ok' })).statusCode).toBe(404);
    });

    it("tasdiq — faqat direktor: javob va yangi eslatma sanasi, jurnalda MOBILE; admin — 403 va hech narsa o'zgarmaydi", async () => {
      const id = await seedVerification(t, w);
      const denied = await schoolReq(t, admin, 'POST', `/leader/payments/verifications/${id}/answer`, { text: 'Qabul', newDate: '2026-11-01' });
      expect(denied.statusCode).toBe(403);
      expect(await t.prisma.schoolVerificationRequest.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'OPEN' });

      // Qayta tasdiqsiz — o'tmaydi (U62).
      const unconfirmed = await schoolReq(t, director, 'POST', `/leader/payments/verifications/${id}/answer`, { text: 'Qabul', newDate: '2026-11-01' });
      expect(unconfirmed.json()).toMatchObject({ statusCode: 403, code: 'STEP_UP_REQUIRED' });
      const ok = await confirmed(`/leader/payments/verifications/${id}/answer`, { text: 'Qabul', newDate: '2026-11-01' });
      expect(ok.statusCode).toBe(201);
      expect(ok.json()).toMatchObject({ status: 'ANSWERED', answer: 'Qabul', answeredByName: expect.any(String), payment: { nextDate: '2026-11-01' } });
      const audit = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { schoolId: w.schoolId, action: 'verification.answer' } });
      expect(audit.channel).toBe('MOBILE');

      const log = (await get(admin, '/leader/audit?channel=MOBILE')).json();
      expect(log.items.map((i: { action: string }) => i.action)).toContain('verification.answer');
      expect(JSON.stringify(log)).not.toMatch(/"before"|"after"|sessionId|"ip"/);
      expect((await get(admin, '/leader/audit?channel=PANEL')).json().items).toEqual([]);
      expect((await get(admin, '/leader/audit?channel=PHONE')).statusCode).toBe(400);
    });
  });

  describe('Audit — «Ustoz kafolati» (U61)', () => {
    type Entry = { id: string; action: string; module: string; actorName: string };

    it("xodim amali — ismsiz, rol bilan; rahbar va tizim — ism bilan; ?actorId, ?search va ?sortBy=actor ta'sirsiz; AUTH yozuvlari yo'q", async () => {
      const staffName = async (id: string) => (await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id } })).fullName;
      const homeroomName = await staffName(w.homeroom.staffId);
      const directorName = await staffName(w.director.staffId);
      const exit = await staffCall(t, w.homeroom, 'POST', '/early-exits', { studentId: w.vali, time: '11:30', reason: 'Shifokor', pickupBy: 'Onasi' });
      expect(exit.statusCode).toBe(201);
      const base = { schoolId: w.schoolId, summary: 'Amal' };
      await t.prisma.schoolAuditLog.createMany({
        data: [
          { ...base, actorId: w.homeroom.staffId, actorName: homeroomName, module: 'AUTH', action: 'auth.login', summary: `${homeroomName} kirdi` },
          { ...base, actorId: w.teacher.staffId, actorName: await staffName(w.teacher.staffId), module: 'LEARNING', action: 'assignment.create' },
          { ...base, actorId: w.director.staffId, actorName: directorName, module: 'STAFF', action: 'staff.update' },
          { ...base, actorId: null, actorName: 'Tizim', channel: 'SYSTEM', module: 'ATTENDANCE', action: 'attendance.autoAbsent' },
          { ...base, actorId: '00000000-0000-4000-8000-000000000000', actorName: "O'chirilgan Xodim", module: 'ATTENDANCE', action: 'attendance.mark' },
        ],
      });

      const log = (await get(admin, '/leader/audit?limit=100')).json() as { items: Entry[]; pagination: { total: number } };
      const byAction = new Map(log.items.map((i) => [i.action, i.actorName]));
      expect(byAction.get('earlyExit.create')).toBe('Sinf rahbari');
      expect(byAction.get('assignment.create')).toBe("O'qituvchi");
      expect(byAction.get('staff.update')).toBe(directorName);
      expect(byAction.get('attendance.autoAbsent')).toBe('Tizim');
      expect(byAction.get('attendance.mark')).toBe('Xodim');
      expect(log.items.filter((i) => i.module === 'AUTH')).toEqual([]);
      expect((await get(admin, '/leader/audit?module=AUTH')).json().items).toEqual([]);
      expect(JSON.stringify(log)).not.toContain(homeroomName);
      for (const item of log.items) expect(item).not.toHaveProperty('actorId');

      // Bitta o'qituvchining amallarini ajratib bo'lmaydi: filtr / qidiruv / ism bo'yicha tartib e'tiborsiz.
      const ids = log.items.map((i) => i.id);
      for (const query of [`actorId=${w.homeroom.staffId}`, `search=${encodeURIComponent(homeroomName)}`, 'sortBy=actor']) {
        const res = await get(admin, `/leader/audit?limit=100&${query}`);
        expect(`${query} ${res.statusCode}`).toBe(`${query} 200`);
        expect(res.json().items.map((i: Entry) => i.id)).toEqual(ids);
      }
    });
  });

  describe('Hisobotlar (U61)', () => {
    it("davrlar: hafta (ISO), oy, o'quv choragi; standart — joriy hafta", async () => {
      await t.prisma.school.update({ where: { id: w.schoolId }, data: { quarters: [{ no: 1, start: '2026-09-02', end: '2026-10-31' }] } });
      expect((await get(director, '/leader/reports')).json()).toMatchObject({ period: 'WEEK', first: '2026-10-19', last: '2026-10-25' });
      expect((await get(director, '/leader/reports?period=QUARTER')).json()).toMatchObject({ period: 'QUARTER', first: '2026-09-02', last: '2026-10-31', quarterNo: 1 });
      expect((await get(director, '/leader/reports?period=MONTH&date=2026-09-15')).json()).toMatchObject({ first: '2026-09-01', last: '2026-09-30' });
      expect((await get(director, '/leader/reports?period=YEAR')).statusCode).toBe(400);
      expect((await get(director, '/leader/reports?period=MONTH&date=2026-13-45')).statusCode).toBe(400);
      expect((await get(director, '/leader/reports?date=2026-02-30')).statusCode).toBe(400);
    });

    it("kayfiyat faqat umumiy (kesim va murojaatlar soni yo'q); e'tibor talab sinflar ro'yxati bor", async () => {
      const report = (await get(admin, '/leader/reports?period=MONTH')).json();
      // 10 dan kam javob — ko'rsatkich ham, ishtirok sonlari ham yo'q (so'rovnomalar soni qoladi).
      expect(report.care).toEqual({ surveys: 0, invited: null, respondents: null, participation: null, wellbeing: null });
      expect(report.attentionClasses).toEqual(expect.any(Array));
      expect(report).not.toHaveProperty('generatedBy');
      expect(findNeverOnMobileKey(report)).toBeNull();
    });
  });
});
