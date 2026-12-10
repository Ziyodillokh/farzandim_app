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

    it("«Sezgir» (?sensitive=true): karta bloki, favqulodda, shoshilinch e'lon, rol o'zgarishi, chek javobi; oddiy amallar va AUTH (2FA) yo'q; kanal bilan birga", async () => {
      const directorName = (await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: w.director.staffId } })).fullName;
      const base = { schoolId: w.schoolId, actorId: w.director.staffId, actorName: directorName, summary: 'Amal' };
      await t.prisma.schoolAuditLog.createMany({
        data: [
          { ...base, module: 'STUDENTS', action: 'card.block', channel: 'MOBILE' },
          { ...base, module: 'SCHOOL_MODE', action: 'emergency.on', channel: 'PANEL' },
          { ...base, module: 'MESSAGES', action: 'announcement.send', channel: 'MOBILE', params: { title: 'Evakuatsiya', recipients: 3, urgent: 1 } },
          { ...base, module: 'PAYMENTS', action: 'verification.close', channel: 'MOBILE' },
          // Sezgir emas: oddiy e'lon, davomat tuzatish, 2FA (AUTH telefonda umuman yo'q).
          { ...base, module: 'MESSAGES', action: 'announcement.send', channel: 'MOBILE', params: { title: "Yig'ilish", recipients: 3 } },
          { ...base, module: 'ATTENDANCE', action: 'attendance.correct', channel: 'MOBILE' },
          { ...base, module: 'AUTH', action: 'auth.totpEnable', channel: 'PANEL' },
        ],
      });
      // Haqiqiy panel tahriri: rol o'zgarsa — `variant: 'role'` (sezgir), faqat lavozim o'zgarsa — oddiy tahrir.
      const duty = (await get(w.director, '/staff')).json().items.find((x: { id: string }) => x.id === w.duty.staffId);
      const form = { fullName: duty.fullName, position: 'Navbatchi', role: 'DUTY', phone: '+998901112255', classIds: [] };
      expect((await schoolReq(t, w.director, 'PUT', `/staff/${w.duty.staffId}`, form)).statusCode).toBe(200);
      expect((await schoolReq(t, w.director, 'PUT', `/staff/${w.duty.staffId}`, { ...form, role: 'TEACHER', classIds: [w.classB] })).statusCode).toBe(200);
      const edits = await t.prisma.schoolAuditLog.findMany({ where: { schoolId: w.schoolId, action: 'staff.update' } });
      expect(edits.map((e) => e.params)).toHaveLength(2);
      expect(edits.map((e) => e.params)).toEqual(expect.arrayContaining([{ name: duty.fullName }, { name: duty.fullName, variant: 'role', role: 'TEACHER' }]));

      const sensitive = (await get(admin, '/leader/audit?sensitive=true&limit=100')).json() as { items: Entry[]; pagination: { total: number } };
      const keys = (items: Entry[]) => items.map((i) => `${i.module} ${i.action}`).sort();
      expect(keys(sensitive.items)).toEqual(['MESSAGES announcement.send', 'PAYMENTS verification.close', 'SCHOOL_MODE emergency.on', 'STAFF staff.update', 'STUDENTS card.block']);
      expect(sensitive.pagination.total).toBe(5);
      expect(sensitive.items.find((i) => i.action === 'staff.update')).toMatchObject({ summary: `Xodim roli o'zgartirildi: ${duty.fullName}` });

      const mobile = (await get(admin, '/leader/audit?sensitive=true&channel=MOBILE&limit=100')).json() as { items: Entry[] };
      expect(keys(mobile.items)).toEqual(['MESSAGES announcement.send', 'PAYMENTS verification.close', 'STUDENTS card.block']);
      // `false` yoki yo'q — hammasi (AUTH siz); boshqa qiymat — 400.
      const all = (await get(admin, '/leader/audit?sensitive=false&limit=100')).json() as { items: Entry[] };
      expect(keys(all.items)).toEqual(expect.arrayContaining([...keys(sensitive.items), 'ATTENDANCE attendance.correct', 'MESSAGES announcement.send', 'STAFF staff.update']));
      expect(all.items.filter((i) => i.action === 'announcement.send' || i.action === 'staff.update')).toHaveLength(4);
      expect(all.items.filter((i) => i.module === 'AUTH')).toEqual([]);
      expect((await get(admin, '/leader/audit?sensitive=yes')).statusCode).toBe(400);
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
      // Davomat yozuvi yo'q — solishtirish ham yo'q.
      expect(report.attendanceTrend).toBeNull();
    });

    it("o'rtacha davomat oldingi teng davrga nisbatan: 0,1 aniqlikda, farq — foiz punkti; oldingi davrda yozuv yoki davr yo'q — farq null", async () => {
      const mark = (studentId: string, classId: string, date: string, status: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED' | 'LEFT_EARLY') =>
        ({ schoolId: w.schoolId, studentId, classId, date, status, source: 'MANUAL' as const });
      await t.prisma.schoolAttendance.createMany({
        data: [
          // Joriy hafta (19–25-oktabr): 3 yozuv, 2 kelgan → 66,7%.
          mark(w.vali, w.classA, '2026-10-19', 'PRESENT'),
          mark(w.malika, w.classA, '2026-10-19', 'ABSENT'),
          mark(w.bek, w.classB, '2026-10-19', 'LATE'),
          // O'tgan hafta (12–18-oktabr): 4 yozuv, 3 kelgan (sababli — kelmagan) → 75%.
          mark(w.vali, w.classA, '2026-10-13', 'PRESENT'),
          mark(w.malika, w.classA, '2026-10-13', 'PRESENT'),
          mark(w.bek, w.classB, '2026-10-13', 'EXCUSED'),
          mark(w.bek, w.classB, '2026-10-14', 'LEFT_EARLY'),
        ],
      });

      const week = (await get(director, '/leader/reports')).json();
      expect(week.attendance.rate).toBe(67);
      expect(week.attendanceTrend).toEqual({ rate: 66.7, previous: { period: 'WEEK', first: '2026-10-12', last: '2026-10-18', rate: 75 }, delta: -8.3 });

      // Oktabr: 7 yozuvdan 5 kelgan → 71,4%; sentabrda yozuv yo'q — farq yo'q.
      expect((await get(director, '/leader/reports?period=MONTH')).json().attendanceTrend).toEqual({
        rate: 71.4,
        previous: { period: 'MONTH', first: '2026-09-01', last: '2026-09-30', rate: null },
        delta: null,
      });

      // Birinchi o'quv choragi — oldingi chorak yo'q (yozgi ta'til oldidagi yil bilan solishtirilmaydi).
      await t.prisma.school.update({ where: { id: w.schoolId }, data: { quarters: [{ no: 1, start: '2026-09-02', end: '2026-10-31' }] } });
      expect((await get(director, '/leader/reports?period=QUARTER')).json().attendanceTrend).toEqual({ rate: 71.4, previous: null, delta: null });
    });
  });
});
