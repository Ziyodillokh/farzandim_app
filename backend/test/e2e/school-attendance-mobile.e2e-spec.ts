// «Parvoz Ustoz» (MOBILE sessiya) — davomat (TZ P21a: U29, U30, U32): «Kutilmoqda» yuqorida, `expectedStatus` bilan
// belgilash (oraliqda karta tegilsa — 409), tuzatish faqat bugun + oldingi 3 o'quv kuni, erta ketish qarori PIN /
// biometrikadan keyingi qayta tasdiq imzosi (U62) va tayyor rad etish sababi bilan; telefonda erta ketishlar — faqat
// bugungi, faqat rahbar sinfi.

import { AttendanceArrivalService } from '../../src/school/attendance/attendance-arrival.service';
import { resetDb } from './db';
import { at, consumerCall, DAY, mobileSessionFor, seedWorld, Session, setNow, staffCall, World } from './school-attendance-fixtures';
import { Device, newDevice, signedReq } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

describe('School attendance — Parvoz Ustoz ilovasi (P21a)', () => {
  let t: TestApp;
  let w: World;
  let phone: Session;
  let device: Device;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    w = await seedWorld(t);
    setNow(t, at(DAY, '08:05'));
    device = newDevice();
    phone = await mobileSessionFor(t, w.homeroom.staffId, { devicePublicKey: device.publicKey });
  });

  afterAll(() => t.close());

  const record = async (studentId: string, date = DAY) =>
    t.prisma.schoolAttendance.findUnique({ where: { studentId_date: { studentId, date } } });

  /** Karta tegishi — kiosk bilan bir xil kirish yadrosi. */
  async function cardArrival(studentId: string) {
    const shift = await t.prisma.schoolShift.findUniqueOrThrow({ where: { id: w.shiftId } });
    await t.app.get(AttendanceArrivalService).arrive({
      schoolId: w.schoolId,
      studentId,
      classId: w.classA,
      shiftStart: shift.start,
      lateAfterMinutes: 10,
      source: 'CARD',
      byStaffId: w.director.staffId,
      now: at(DAY, '08:05'),
    });
  }

  describe('sinf ro\'yxati (U29)', () => {
    it('?order=waiting — «Kutilmoqda»dagilar yuqorida, eshik ma\'lumoti bilan; odatiy tartib — ism bo\'yicha', async () => {
      await cardArrival(w.vali);
      const byName = (await staffCall(t, phone, 'GET', `/classes/${w.classA}/today`)).json();
      expect(byName.rows.map((r: { studentId: string }) => r.studentId)).toEqual([w.vali, w.malika]);

      const res = await staffCall(t, phone, 'GET', `/classes/${w.classA}/today?order=waiting`);
      expect(res.statusCode).toBe(200);
      const rows = res.json().rows;
      expect(rows.map((r: { studentId: string }) => r.studentId)).toEqual([w.malika, w.vali]);
      expect(rows[0].record).toBeNull();
      expect(rows[1].record).toMatchObject({ status: 'PRESENT', inAt: '08:05', source: 'CARD' });
      expect((await staffCall(t, phone, 'GET', `/classes/${w.classA}/today?order=x`)).statusCode).toBe(400);
    });

    it('telefonda faqat o\'z sinfi; panelning boshqa davomat yo\'llari telefonga yopiq', async () => {
      expect((await staffCall(t, phone, 'GET', `/classes/${w.classB}/today`)).statusCode).toBe(403);
      for (const url of [`/classes/${w.classA}?date=${DAY}`, '/board', '/feed', '/corrections']) {
        const res = await staffCall(t, phone, 'GET', url);
        expect(res.json()).toMatchObject({ code: 'MOBILE_NOT_ALLOWED' });
      }
    });
  });

  describe('belgilash: expectedStatus (U29)', () => {
    it('kutilgan holat mos — yoziladi; oraliqda karta tegilgan bo\'lsa — 409 STATUS_CHANGED va joriy yozuv, hech narsa o\'zgarmaydi', async () => {
      const ok = await staffCall(t, phone, 'POST', '/mark', { studentId: w.malika, status: 'ABSENT', expectedStatus: null });
      expect(ok.statusCode).toBe(200);
      expect(ok.json()).toMatchObject({ status: 'ABSENT', source: 'MANUAL' });

      await cardArrival(w.vali);
      const stale = await staffCall(t, phone, 'POST', '/mark', { studentId: w.vali, status: 'ABSENT', expectedStatus: null });
      expect(stale.statusCode).toBe(409);
      expect(stale.json()).toMatchObject({ code: 'CONFLICT', message: 'STATUS_CHANGED', current: { status: 'PRESENT', inAt: '08:05', source: 'CARD' } });
      expect(await record(w.vali)).toMatchObject({ status: 'PRESENT' });

      // Yangilangan ro'yxat bilan: mavjud holatni o'zgartirish — sabab shart.
      const noReason = await staffCall(t, phone, 'POST', '/mark', { studentId: w.vali, status: 'LATE', expectedStatus: 'PRESENT' });
      expect(noReason.json()).toMatchObject({ code: 'VALIDATION', message: 'reason: errors.form.required' });
      const fixed = await staffCall(t, phone, 'POST', '/mark', { studentId: w.vali, status: 'LATE', expectedStatus: 'PRESENT', reason: 'Darsga kechikdi' });
      expect(fixed.json()).toMatchObject({ status: 'LATE' });
    });

    it('natija allaqachon shunday bo\'lsa — 409 emas, o\'zgarishsiz qaytadi (qayta yuborish xavfsiz)', async () => {
      await cardArrival(w.vali);
      const same = await staffCall(t, phone, 'POST', '/mark', { studentId: w.vali, status: 'PRESENT', expectedStatus: null });
      expect(same.statusCode).toBe(200);
      expect(same.json()).toMatchObject({ status: 'PRESENT', source: 'CARD' });
    });

    it('expectedStatus yuborilmasa — avvalgidek (panel); noto\'g\'ri qiymat — 400', async () => {
      await cardArrival(w.vali);
      const panel = await staffCall(t, w.homeroom, 'POST', '/mark', { studentId: w.vali, status: 'LATE', reason: 'Kechikdi' });
      expect(panel.json()).toMatchObject({ status: 'LATE' });
      const bad = await staffCall(t, phone, 'POST', '/mark', { studentId: w.malika, status: 'ABSENT', expectedStatus: 'GONE' });
      expect(bad.json()).toMatchObject({ code: 'VALIDATION' });
    });
  });

  describe('tuzatish: telefonda bugun va oldingi 3 o\'quv kuni (U30)', () => {
    // DAY — seshanba 2026-10-20; o'quv kunlari du–sh: oldingi 3 tasi — 19 (du), 17 (sh), 16 (ju).
    const correct = (s: Session, date: string) =>
      staffCall(t, s, 'POST', '/corrections', { studentId: w.malika, date, status: 'EXCUSED', reason: 'Ma\'lumotnoma keltirdi' });

    it('3-o\'quv kuni orqaga — mumkin, 4-chisi — 403 MOBILE_DATE_LIMIT; panelda cheklov yo\'q', async () => {
      for (const date of ['2026-10-19', '2026-10-17', '2026-10-16']) expect((await correct(phone, date)).statusCode).toBe(200);
      const old = await correct(phone, '2026-10-15');
      expect(old.statusCode).toBe(403);
      expect(old.json()).toMatchObject({ code: 'FORBIDDEN', message: 'MOBILE_DATE_LIMIT' });
      expect(await record(w.malika, '2026-10-15')).toBeNull();
      expect((await correct(w.homeroom, '2026-10-15')).statusCode).toBe(200);
    });

    it('bayram o\'quv kuni hisoblanmaydi — chegara orqaga suriladi', async () => {
      await t.prisma.schoolHoliday.create({ data: { schoolId: w.schoolId, date: '2026-10-19', name: 'Bayram' } });
      expect((await correct(phone, '2026-10-15')).statusCode).toBe(200);
      expect((await correct(phone, '2026-10-14')).json()).toMatchObject({ code: 'FORBIDDEN', message: 'MOBILE_DATE_LIMIT' });
    });
  });

  describe('erta ketish (U32)', () => {
    const exitInput = (studentId: string) => ({ studentId, time: '11:30', reason: 'Shifokor qabuli', pickupBy: 'Onasi' });
    const parentRequest = async () => (await consumerCall(t, w.parent.token, 'POST', '/parent/school/early-exits', exitInput(w.vali))).json().id as string;
    /** Telefondagi qaror — qayta tasdiq imzosi bilan (ilova PIN / biometrikadan keyin imzolaydi). */
    const decide = (id: string, body: object) => signedReq(t, phone, device, 'POST', `/api/school/attendance/early-exits/${id}/decision`, body);

    it('telefonda qaror: qayta tasdiq imzosisiz — 403 STEP_UP_REQUIRED (`confirm: true` yetmaydi); rad etish tayyor sabab bilan, sabab ota-onaga boradi', async () => {
      const id = await parentRequest();
      const list = (await staffCall(t, phone, 'GET', '/early-exits')).json();
      expect(list).toEqual([expect.objectContaining({ id, status: 'PENDING', studentName: 'Aliyev Vali', className: '7-A', rejectReason: null })]);

      const unsigned = await staffCall(t, phone, 'POST', `/early-exits/${id}/decision`, { approve: true, confirm: true });
      expect(unsigned.json()).toMatchObject({ statusCode: 403, code: 'STEP_UP_REQUIRED' });
      expect(await t.prisma.schoolEarlyExit.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'PENDING' });
      const noReason = await decide(id, { approve: false, confirm: true });
      expect(noReason.json()).toMatchObject({ code: 'VALIDATION', message: 'rejectReason: errors.form.required' });
      expect(await t.prisma.schoolEarlyExit.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'PENDING' });

      const rejected = await decide(id, { approve: false, confirm: true, rejectReason: 'CALL_SCHOOL' });
      expect(rejected.statusCode).toBe(200);
      expect(rejected.json()).toMatchObject({ status: 'REJECTED', rejectReason: 'CALL_SCHOOL', decidedByStaffId: w.homeroom.staffId });
      expect(t.fcm.pushesTo(w.parent.userId)).toEqual([
        expect.objectContaining({ title: 'Erta ketish rad etildi', body: expect.stringContaining('sinf rahbari bilan bog\'laning') }),
      ]);
      const mine = (await consumerCall(t, w.parent.token, 'GET', '/parent/school/early-exits')).json();
      expect(mine).toEqual([expect.objectContaining({ id, status: 'REJECTED', rejectReason: 'CALL_SCHOOL' })]);

      // Panelda (yoki boshqa telefonda) allaqachon hal qilingan — 409.
      const again = await decide(id, { approve: true, confirm: true });
      expect(again.json()).toMatchObject({ code: 'CONFLICT', message: 'REJECTED' });
    });

    it('telefonda tasdiqlash — imzo tasdiqning o\'zi (`confirm` ixtiyoriy); panel qarori avvalgidek (tasdiqsiz, sababsiz rad etish mumkin)', async () => {
      const id = await parentRequest();
      const approved = await decide(id, { approve: true });
      expect(approved.json()).toMatchObject({ status: 'APPROVED', rejectReason: null });

      const other = (await staffCall(t, w.homeroom, 'POST', '/early-exits', exitInput(w.malika))).json().id;
      const panel = await staffCall(t, w.homeroom, 'POST', `/early-exits/${other}/decision`, { approve: false });
      expect(panel.json()).toMatchObject({ status: 'REJECTED', rejectReason: null });
      const unknown = await staffCall(t, w.homeroom, 'POST', `/early-exits/${other}/decision`, { approve: false, rejectReason: 'NOPE' });
      expect(unknown.json()).toMatchObject({ code: 'VALIDATION' });
    });

    it('telefondan ota-ona nomidan so\'rov yaratish; ro\'yxat — faqat bugungi va faqat rahbar sinfi', async () => {
      const created = await staffCall(t, phone, 'POST', '/early-exits', exitInput(w.malika));
      expect(created.statusCode).toBe(201);
      await t.prisma.schoolEarlyExit.create({
        data: { schoolId: w.schoolId, studentId: w.vali, classId: w.classA, date: '2026-10-19', time: '12:00', reason: 'Kecha', pickupBy: 'Otasi' },
      });
      const mine = (await staffCall(t, phone, 'GET', '/early-exits')).json();
      expect(mine.map((e: { date: string }) => e.date)).toEqual([DAY]);
      expect((await staffCall(t, w.homeroom, 'GET', '/early-exits')).json()).toHaveLength(2);
      expect((await staffCall(t, phone, 'POST', '/early-exits', exitInput(w.bek))).statusCode).toBe(403);
    });

    it('telefonda faqat bugungi so\'rov hal qilinadi (eskisi — panelda)', async () => {
      const old = await t.prisma.schoolEarlyExit.create({
        data: { schoolId: w.schoolId, studentId: w.vali, classId: w.classA, date: '2026-10-19', time: '12:00', reason: 'Kecha', pickupBy: 'Otasi' },
      });
      const res = await decide(old.id, { approve: true, confirm: true });
      expect(res.json()).toMatchObject({ code: 'FORBIDDEN', message: 'MOBILE_DATE_LIMIT' });
      expect(t.fcm.pushesTo(w.parent.userId)).toEqual([]);
      expect((await staffCall(t, w.homeroom, 'POST', `/early-exits/${old.id}/decision`, { approve: true })).json()).toMatchObject({ status: 'APPROVED' });
    });

    it("tasdiqlangan erta ketish: fan o'qituvchisi telefonidagi sinf ro'yxatida tuzatish sababi va kim tuzatgani yo'q; sinf rahbarida — bor", async () => {
      await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: w.teacher.staffId, classId: w.classA, subject: 'MATH', startsOn: '2000-01-01' } });
      await cardArrival(w.vali);
      const id = await parentRequest();
      expect((await decide(id, { approve: true })).json()).toMatchObject({ status: 'APPROVED' });

      type Row = { studentId: string; record: { status: string; corrections: Array<Record<string, unknown>> } | null };
      const valiOf = async (s: Session) => {
        const res = await staffCall(t, s, 'GET', `/classes/${w.classA}/today`);
        expect(res.statusCode).toBe(200);
        return (res.json().rows as Row[]).find((r) => r.studentId === w.vali)!.record!;
      };
      const teacherView = await valiOf(await mobileSessionFor(t, w.teacher.staffId));
      expect(teacherView.status).toBe('LEFT_EARLY');
      expect(teacherView.corrections).toEqual([{ at: expect.any(String), from: 'PRESENT', to: 'LEFT_EARLY' }]);

      const homeroomView = await valiOf(phone);
      expect(homeroomView.corrections).toEqual([
        expect.objectContaining({ from: 'PRESENT', to: 'LEFT_EARLY', byStaffId: w.homeroom.staffId, reason: expect.stringContaining('Shifokor qabuli') }),
      ]);
      // Panel o'zgarmagan.
      expect((await valiOf(w.teacher)).corrections[0]).toHaveProperty('reason');
    });

    it('fan o\'qituvchisi telefonda erta ketishlarni ko\'rmaydi (sinf rahbari ishi)', async () => {
      const teacherPhone = await mobileSessionFor(t, w.teacher.staffId);
      await parentRequest();
      expect((await staffCall(t, teacherPhone, 'GET', '/early-exits')).statusCode).toBe(403);
      expect((await staffCall(t, teacherPhone, 'GET', `/classes/${w.classB}/today`)).statusCode).toBe(200);
    });
  });
});
