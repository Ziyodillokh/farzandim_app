// TZ U56 (R4b): rahbar telefonidan e'lon — vasiylarga (butun maktab / sinflar) sukut bo'yicha tanaffusda, xodimlarga —
// navbat orqali (dars paytida kutadi), «Shoshilinch» — faqat direktor, darhol va jurnalda belgilanadi. Xodim e'loni
// lentada (telefon va panel) faqat oluvchiga; rahbar ro'yxatida — vasiy va xodim e'lonlari, qoralamalarsiz.

import { SchoolTokensService } from '../../src/school/auth/school-tokens.service';
import { CommsDispatcherService } from '../../src/school/comms/comms-dispatcher.service';
import { StaffPushDispatcher } from '../../src/school/staff-notify/staff-push-dispatcher.service';
import { resetDb } from './db';
import { at, DAY, mobileSessionFor, seedWorld, Session, setNow, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { Device, newDevice, stepUpHeader } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

const TOKEN = 'push-token-teacher';
const lesson = (weekday: number, periodNo: number, subject: string) => ({ weekday, periodNo, subject });

describe("Rahbar telefonidan e'lonlar (R4b, TZ U56)", () => {
  let t: TestApp;
  let w: World;
  let director: Session;
  let admin: Session;
  let teacherPhone: Session;

  const devices = new Map<string, Device>();
  /** Rahbar yuborishi — qayta tasdiq imzosi bilan (TZ U62). */
  const send = (s: Session, body: object) =>
    t.app.inject({
      method: 'POST',
      url: '/api/school/leader/announcements',
      headers: { authorization: `Bearer ${s.token}`, 'x-step-up': stepUpHeader(devices.get(s.staffId)!, s.sessionId!, 'POST', '/api/school/leader/announcements') },
      payload: body,
    });
  const leader = async (staffId: string) => {
    const device = newDevice();
    devices.set(staffId, device);
    return mobileSessionFor(t, staffId, { mfa: true, devicePublicKey: device.publicKey });
  };
  const school = (extra: object = {}) => ({ target: 'SCHOOL', title: 'Ota-onalar majlisi', body: 'Juma kuni 17:00 da', ...extra });
  const pushesToTeacher = () => t.fcm.sent.filter((s) => s.tokens?.includes(TOKEN)).map((s) => s.payload);

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    w = await seedWorld(t);
    // 8-B matematika o'qituvchisi: seshanba 1-dars (08:00–08:45).
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { subject: 'MATH' } });
    expect((await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classB}`, { lessons: [lesson(2, 1, 'math')] })).statusCode).toBe(200);
    setNow(t, at(DAY, '08:20'));
    director = await leader(w.director.staffId);
    admin = await leader(w.admin.staffId);
    const staff = await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: w.teacher.staffId } });
    const session = await t.prisma.schoolStaffSession.create({
      data: { schoolId: w.schoolId, staffId: staff.id, channel: 'MOBILE', tokenHash: 'ann-teacher', pushToken: TOKEN, expiresAt: new Date(Date.now() + 3_600_000) },
    });
    teacherPhone = { token: t.app.get(SchoolTokensService).signAccess({ sub: staff.id, sch: w.schoolId, sid: session.id, tv: staff.tokenVersion }), staffId: staff.id };
  });

  afterAll(() => t.close());

  it('qayta tasdiqsiz (imzosiz) — 403 STEP_UP_REQUIRED, hech narsa yuborilmaydi', async () => {
    const res = await schoolReq(t, director, 'POST', '/leader/announcements', school());
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: 'STEP_UP_REQUIRED' });
    expect(await t.prisma.schoolAnnouncement.count()).toBe(0);
  });

  describe('vasiylarga', () => {
    it('dars paytida — joriy dars tugashiga rejalashtiriladi; tanaffusda — darhol', async () => {
      const scheduled = await send(admin, school());
      expect(scheduled.statusCode).toBe(201);
      expect(scheduled.json()).toMatchObject({ target: 'SCHOOL', status: 'SCHEDULED', scheduledAt: '2026-10-20T08:45:00', urgent: false });
      expect(await t.prisma.schoolAnnouncement.findFirstOrThrow({ where: { schoolId: w.schoolId } })).toMatchObject({ status: 'SCHEDULED', priority: 'NORMAL' });
      expect(await t.prisma.schoolAuditLog.count({ where: { action: 'announcement.schedule' } })).toBe(1);

      setNow(t, at(DAY, '08:50'));
      const now = await send(admin, school({ title: 'Tanaffusda' }));
      expect(now.json()).toMatchObject({ status: 'SENT', scheduledAt: null });
      expect(now.json().stats.recipients).toBeGreaterThan(0);
    });

    it('sinflarga — faqat shu sinf vasiylari, javobda sinf nomlari', async () => {
      const res = await send(admin, school({ target: 'CLASSES', classIds: [w.classB] }));
      expect(res.statusCode).toBe(201);
      expect(res.json()).toMatchObject({ target: 'CLASSES', audienceNames: ['8-B'] });
      expect(JSON.stringify(res.json())).not.toContain(w.classB);
    });

    it('«Shoshilinch» — faqat direktor: darhol, muhim, jurnalda belgilanadi; admin — 403 URGENT_DIRECTOR_ONLY', async () => {
      const denied = await send(admin, school({ urgent: true }));
      expect(denied.statusCode).toBe(403);
      expect(denied.json()).toMatchObject({ code: 'URGENT_DIRECTOR_ONLY' });
      expect(await t.prisma.schoolAnnouncement.count()).toBe(0);

      const res = await send(director, school({ urgent: true }));
      expect(res.json()).toMatchObject({ status: 'SENT', urgent: true });
      expect(await t.prisma.schoolAnnouncement.findFirstOrThrow({ where: { schoolId: w.schoolId } })).toMatchObject({ priority: 'IMPORTANT' });
      const audit = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { action: 'announcement.send' } });
      expect(audit).toMatchObject({ channel: 'MOBILE', params: expect.objectContaining({ urgent: 1 }) });
      expect(audit.summary).toMatch(/^Shoshilinch/);
    });

    it('rejalashtirilgani tanaffus kelganda mavjud dispetcher bilan yuboriladi', async () => {
      const id = (await send(admin, school())).json().id as string;
      await t.app.get(CommsDispatcherService).dispatchDue(at(DAY, '08:46'));
      expect(await t.prisma.schoolAnnouncement.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'SENT' });
    });
  });

  describe('xodimlarga', () => {
    const dispatch = (hhmm: string) => t.app.get(StaffPushDispatcher).dispatchDue(at(DAY, hhmm));

    it("navbat: dars paytida kutadi, tanaffusda keladi (faqat toifa); yuboruvchiga yo'q; lentada — oluvchilarga", async () => {
      const res = await send(director, { target: 'STAFF', title: 'Pedagogik kengash', body: 'Bugun 15:00 da, 2-xona' });
      expect(res.statusCode).toBe(201);
      expect(res.json()).toMatchObject({ target: 'STAFF', status: 'SENT', urgent: false, recipients: expect.any(Number) });
      const queued = await t.prisma.schoolStaffPushQueue.findMany({ where: { kind: 'ANNOUNCEMENT' } });
      expect(queued.map((q) => q.staffId)).not.toContain(w.director.staffId);
      expect(queued.map((q) => q.staffId)).toEqual(expect.arrayContaining([w.teacher.staffId, w.psych.staffId, w.admin.staffId]));
      expect(queued.every((q) => q.urgency === 'NEXT_BREAK')).toBe(true);

      await dispatch('08:20');
      expect(pushesToTeacher()).toEqual([]);
      await dispatch('08:50');
      expect(pushesToTeacher()).toEqual([expect.objectContaining({ title: "Maktab e'loni", data: expect.objectContaining({ kind: 'ANNOUNCEMENT' }) })]);
      expect(JSON.stringify(pushesToTeacher())).not.toMatch(/kengash|15:00/);

      const feed = (await schoolReq(t, teacherPhone, 'GET', '/notifications/feed')).json();
      expect(feed).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            kind: 'STAFF_ANNOUNCEMENT',
            params: expect.objectContaining({ title: 'Pedagogik kengash', body: 'Bugun 15:00 da, 2-xona', byName: expect.any(String) }),
          }),
        ]),
      );
      // Panelda ham (ilovasiz xodim — psixolog); yuboruvchining o'zida — yo'q.
      const panel = (await schoolReq(t, w.psych, 'GET', '/notifications/feed')).json();
      expect(panel.map((i: { kind: string }) => i.kind)).toContain('STAFF_ANNOUNCEMENT');
      // Yozuvda ism yo'q (faqat id) — hisob anonimlashtirilsa, lentada yangi ism.
      const stored = await t.prisma.schoolStaffNotification.findFirstOrThrow({ where: { kind: 'STAFF_ANNOUNCEMENT' } });
      expect(stored.params).toMatchObject({ byStaffId: w.director.staffId });
      expect(stored.params).not.toHaveProperty('byName');
      await t.prisma.schoolStaff.update({ where: { id: w.director.staffId }, data: { fullName: 'Sobiq xodim' } });
      const renamed = (await schoolReq(t, w.psych, 'GET', '/notifications/feed')).json();
      expect(renamed.find((i: { kind: string }) => i.kind === 'STAFF_ANNOUNCEMENT').params.byName).toBe('Sobiq xodim');
      const own = (await schoolReq(t, director, 'GET', '/notifications/feed')).json();
      expect(own.map((i: { kind: string }) => i.kind)).not.toContain('STAFF_ANNOUNCEMENT');
    });

    it("oluvchi yo'q (yuboruvchidan boshqa faol xodim yo'q) — 400, lentaga hech narsa yozilmaydi", async () => {
      await t.prisma.schoolStaff.updateMany({ where: { schoolId: w.schoolId, id: { not: w.director.staffId } }, data: { active: false } });
      const res = await send(director, { target: 'STAFF', title: 'Bo\'sh', body: 'Hech kimga' });
      expect(res.statusCode).toBe(400);
      expect(await t.prisma.schoolStaffNotification.count({ where: { kind: 'STAFF_ANNOUNCEMENT' } })).toBe(0);
    });

    it('shoshilinch — darhol, dars paytida ham', async () => {
      await send(director, { target: 'STAFF', title: 'Evakuatsiya mashqi', body: 'Hozir', urgent: true });
      await dispatch('08:20');
      expect(pushesToTeacher()).toHaveLength(1);
    });
  });

  describe('yuborishdan oldin: kimga yetadi va qachon ketadi (reach)', () => {
    const reach = (s: Session, query: string) => schoolReq(t, s, 'GET', `/leader/announcements/reach?${query}`);

    it("oilalar (ilovada / SMS) va o'quvchilar — yuborilgandagi oluvchilar bilan aynan bir xil; tanaffus vaqti", async () => {
      const all = await reach(admin, 'target=SCHOOL');
      expect(all.statusCode).toBe(200);
      // 08:20 — 8-B da 1-dars (08:45 gacha): vasiylarga e'lon tanaffusda ketadi.
      expect(all.json()).toMatchObject({ target: 'SCHOOL', includeStudents: false, breakAt: '2026-10-20T08:45' });
      const { guardians, linked, sms, students } = all.json() as Record<string, number>;
      expect(linked).toBeGreaterThan(0);
      expect(linked + sms).toBe(guardians);
      expect(students).toBe(await t.prisma.schoolStudent.count({ where: { schoolId: w.schoolId, archived: false } }));

      // Tanaffus smena qo'ng'irog'i bo'yicha (yuborishdagi kabi), sinf jadvali emas; takroriy va vergulli sinflar bir xil.
      const classA = (await reach(admin, `target=CLASSES&classIds=${w.classA},${w.classA}&includeStudents=true`)).json();
      expect(classA).toMatchObject({ target: 'CLASSES', includeStudents: true, breakAt: '2026-10-20T08:45' });
      expect(classA.guardians).toBeLessThanOrEqual(guardians);
      const repeated = (await reach(admin, `target=CLASSES&classIds=${w.classA}&classIds=${w.classB}`)).json();
      expect(repeated.students).toBe(students);

      setNow(t, at(DAY, '08:50'));
      expect((await reach(admin, 'target=SCHOOL')).json().breakAt).toBeNull();
      const sent = await send(admin, school());
      expect(sent.json().stats.recipients).toBe(guardians);
    });

    it("xodimlarga — yuboruvchidan boshqa faol xodimlar soni; vaqt yo'q (har biriga o'z tanaffusida)", async () => {
      const res = await reach(director, 'target=STAFF');
      expect(res.statusCode).toBe(200);
      const expected = await t.prisma.schoolStaff.count({
        where: { schoolId: w.schoolId, active: true, anonymizedAt: null, id: { not: w.director.staffId } },
      });
      expect(res.json()).toEqual({ target: 'STAFF', staff: expected, breakAt: null });
      expect(expected).toBeGreaterThan(0);
    });

    it("yuborish qoidalari bilan bir xil: sinf rahbari — faqat o'z sinfi; noto'g'ri so'rov — 400; hech narsa yuborilmaydi", async () => {
      expect((await reach(w.homeroom, `target=CLASSES&classIds=${w.classA}`)).statusCode).toBe(200);
      expect((await reach(w.homeroom, `target=CLASSES&classIds=${w.classB}`)).statusCode).toBe(403);
      expect((await reach(w.homeroom, 'target=SCHOOL')).statusCode).toBe(403);
      expect((await reach(w.homeroom, 'target=STAFF')).statusCode).toBe(403);
      expect((await reach(w.teacher, 'target=SCHOOL')).statusCode).toBe(403);

      expect((await reach(admin, 'target=CLASSES')).statusCode).toBe(400);
      expect((await reach(admin, 'target=CLASSES&classIds=missing-class')).statusCode).toBe(400);
      expect((await reach(admin, 'target=PARENTS')).statusCode).toBe(400);
      expect((await reach(admin, 'target=SCHOOL&extra=1')).statusCode).toBe(400);
      expect(await t.prisma.schoolAnnouncement.count()).toBe(0);
      expect(await t.prisma.schoolStaffNotification.count({ where: { kind: 'STAFF_ANNOUNCEMENT' } })).toBe(0);
    });
  });

  it("ro'yxat: vasiy va xodim e'lonlari, yangisi birinchi; qoralamalar yo'q", async () => {
    await send(admin, school({ title: 'Birinchi' }));
    setNow(t, at(DAY, '08:50'));
    await send(director, { target: 'STAFF', title: 'Ikkinchi', body: 'Xodimlarga' });
    await t.prisma.schoolAnnouncement.create({ data: { schoolId: w.schoolId, byStaffId: w.director.staffId, title: 'Qoralama', body: 'x', audience: { kind: 'SCHOOL' }, status: 'DRAFT' } });
    const list = await schoolReq(t, admin, 'GET', '/leader/announcements');
    expect(list.statusCode).toBe(200);
    expect(list.json().items.map((i: { title: string }) => i.title)).toEqual(['Ikkinchi', 'Birinchi']);
    expect(list.json().items[0]).toMatchObject({ target: 'STAFF', authorName: expect.any(String) });
    expect(list.json().items[1]).toMatchObject({ target: 'SCHOOL', status: 'SCHEDULED', stats: expect.objectContaining({ recipients: expect.any(Number) }) });

    // Sahifalash: jami — haqiqiy son (olingan qatorlar emas).
    await send(admin, school({ title: 'Uchinchi' }));
    const page2 = (await schoolReq(t, admin, 'GET', '/leader/announcements?page=2&limit=1')).json();
    expect(page2.pagination).toMatchObject({ page: 2, limit: 1, total: 3 });
    expect(page2.items).toHaveLength(1);
  });
});
