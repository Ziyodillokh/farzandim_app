// TZ P23 (U05): «Namuna maktabi» — demo maktab seed'i va har tungi tiklash (takror ishlaganda zarar qilmaydi), do'kon
// tekshiruvchilari hisoblari (bitta telefon qoidasidan ozod, faqat demo maktabda), maktablararo ro'yxatda belgi;
// tekshiruvchi har tabda kontent ko'radi: ota-ona yozishmalari, bildirishnomalar, daftar rasmli ishlar.

import { SchoolCryptoService } from '../../src/school/common/school-crypto.service';
import { DemoSchoolService } from '../../src/school/demo/demo-school.service';
import { DemoSchoolSettings } from '../../src/school/demo/demo-school.settings';
import { DEMO_SCHOOL_CODE, demoHomeworkId } from '../../src/school/demo/demo-school.data';
import { demoId } from '../../src/school/demo/demo-ids';
import { sniffImage } from '../../src/school/homework/homework-image';
import { resetDb } from './db';
import { createModerator } from './factories';
import { memoryStorage } from './school-child-fixtures';
import { createSchool, createStaff, PASSWORD } from './school-fixtures';
import { Device, deviceBody, newDevice, signedRefresh } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

const REVIEWER_PASSWORD = 'Demo-Review-2026!';

describe('«Namuna maktabi» demo maktabi (P23)', () => {
  let t: TestApp;
  let demo: DemoSchoolService;
  let settings: DemoSchoolSettings;
  const storage = memoryStorage();

  const post = (url: string, payload?: object) => t.app.inject({ method: 'POST', url: `/api/school${url}`, payload });
  const get = (token: string, url: string) => t.app.inject({ method: 'GET', url: `/api/school${url}`, headers: { authorization: `Bearer ${token}` } });
  const reviewerLogin = (username: string, device: Device, over: object = {}) =>
    post('/auth/mobile/login', { school: DEMO_SCHOOL_CODE, username, password: REVIEWER_PASSWORD, device: deviceBody(device), ...over });

  const counts = async (schoolId: string) => ({
    classes: await t.prisma.schoolClass.count({ where: { schoolId } }),
    staff: await t.prisma.schoolStaff.count({ where: { schoolId } }),
    students: await t.prisma.schoolStudent.count({ where: { schoolId } }),
    cards: await t.prisma.schoolCard.count({ where: { schoolId } }),
    blockedCards: await t.prisma.schoolCard.count({ where: { schoolId, status: 'BLOCKED' } }),
    guardians: await t.prisma.schoolGuardian.count({ where: { schoolId } }),
    assignments: await t.prisma.schoolTeachingAssignment.count({ where: { schoolId } }),
    lessons: await t.prisma.schoolTimetableLesson.count({ where: { schoolId } }),
    homework: await t.prisma.schoolLearningAssignment.count({ where: { schoolId } }),
    submissions: await t.prisma.schoolHomeworkSubmission.count({ where: { student: { schoolId } } }),
    notes: await t.prisma.schoolStudentNote.count({ where: { schoolId } }),
    photos: await t.prisma.schoolHomeworkPhoto.count({ where: { submission: { student: { schoolId } } } }),
    threads: await t.prisma.schoolParentThread.count({ where: { schoolId } }),
    messages: await t.prisma.schoolParentMessage.count({ where: { thread: { schoolId } } }),
    notifications: await t.prisma.schoolStaffNotification.count({ where: { schoolId } }),
  });

  beforeAll(async () => {
    t = await createTestApp({ storage });
    demo = t.app.get(DemoSchoolService);
    settings = t.app.get(DemoSchoolSettings);
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    jest.restoreAllMocks();
    jest.spyOn(settings, 'reviewerPassword').mockReturnValue(REVIEWER_PASSWORD);
  });

  afterAll(() => t.close());

  describe('seed va tiklash', () => {
    it('yaratadi; ikkinchi marta — o\'sha identifikatorlar, hech narsa ko\'paymaydi', async () => {
      const first = await demo.reset();
      const school = await t.prisma.school.findUniqueOrThrow({ where: { code: DEMO_SCHOOL_CODE } });
      expect(school).toMatchObject({ id: demoId('school'), isDemo: true, name: 'Namuna maktabi', status: 'ACTIVE', ustozEnabled: true });
      const before = await counts(school.id);
      expect(before).toMatchObject({ classes: 4, staff: 10, students: 48, assignments: 24, lessons: 144, homework: 6, notes: 0 });
      expect(before).toMatchObject({ threads: 6, messages: 13, notifications: 3 });
      expect(before).toMatchObject({ cards: 46, blockedCards: 1 });
      expect(before.submissions).toBeGreaterThan(0);
      expect(before.photos).toBeGreaterThan(0);
      expect(first).toMatchObject({ schoolId: school.id, created: true, photos: before.photos, threads: 6 });
      expect(await t.prisma.schoolLearningAssignment.count({ where: { schoolId: school.id, subjectKey: null } })).toBe(0);

      const second = await demo.reset();
      expect(second).toMatchObject({ schoolId: school.id, created: false });
      expect(await counts(school.id)).toEqual(before);
      expect(await t.prisma.school.count()).toBe(1);
    });

    it('o\'zgarishlar qaytadi, qo\'shilganlar o\'chadi, qulf ochiladi — tekshiruvchi sessiyasi saqlanadi', async () => {
      await demo.reset();
      const schoolId = demoId('school');
      const device = newDevice();
      const login = await reviewerLogin('app-review', device);
      expect(login.statusCode).toBe(200);
      const { refreshToken, sessionId } = login.json() as { refreshToken: string; sessionId: string };
      const before = await counts(schoolId);

      const student = await t.prisma.schoolStudent.findFirstOrThrow({ where: { schoolId } });
      await t.prisma.schoolStudent.update({ where: { id: student.id }, data: { firstName: 'Buzilgan' } });
      await t.prisma.schoolStudentNote.create({ data: { schoolId, studentId: student.id, byStaffId: demoId('staff:rahimova'), text: 'Tekshiruvchi yozdi' } });
      const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId } });
      await t.prisma.schoolClass.create({ data: { schoolId, grade: 11, letter: 'Z', name: '11-Z', shiftId: shift.id } });
      await t.prisma.schoolTimetableLesson.deleteMany({ where: { schoolId, weekday: 1 } });
      await t.prisma.school.update({ where: { id: schoolId }, data: { name: 'Boshqa nom', ustozEnabled: false } });
      await t.prisma.schoolStaff.create({ data: { schoolId, fullName: 'Ortiqcha xodim', role: 'TEACHER' } });
      await t.prisma.schoolStaff.update({
        where: { id: demoId('staff:ergashev') },
        data: { failedLogins: 5, lockedUntil: new Date(Date.now() + 3_600_000), fullName: 'Buzilgan ism' },
      });

      await demo.reset();
      expect(await counts(schoolId)).toEqual(before);
      expect(await t.prisma.schoolStudent.findUniqueOrThrow({ where: { id: student.id } })).toMatchObject({ firstName: student.firstName });
      expect(await t.prisma.school.findUniqueOrThrow({ where: { id: schoolId } })).toMatchObject({ name: 'Namuna maktabi', ustozEnabled: true });
      expect(await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: demoId('staff:ergashev') } })).toMatchObject({
        failedLogins: 0,
        lockedUntil: null,
        fullName: 'Jasur Ergashev',
      });

      const session = await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: sessionId } });
      expect(session.revokedAt).toBeNull();
      expect((await post('/auth/mobile/refresh', signedRefresh(device, refreshToken))).statusCode).toBe(200);
    });

    it('haqiqiy maktab shu kodni egallagan bo\'lsa — tegmaydi, xato beradi', async () => {
      const { school } = await createSchool(t.prisma, DEMO_SCHOOL_CODE);
      await expect(demo.reset()).rejects.toThrow(/not a demo school/);
      expect(await t.prisma.school.findUniqueOrThrow({ where: { id: school.id } })).toMatchObject({ isDemo: false, name: 'Test maktab' });
      expect(await t.prisma.schoolClass.count({ where: { schoolId: school.id } })).toBe(0);
    });

    it('sinf rahbarlari haqiqiy tizim invariantida: faol HOMEROOM; saqlangan qatordagi eski rol ham tuzatiladi', async () => {
      await demo.reset();
      await t.prisma.schoolStaff.update({ where: { id: demoId('staff:rahimova') }, data: { role: 'TEACHER', active: false } });

      await demo.reset();

      const classes = await t.prisma.schoolClass.findMany({
        where: { schoolId: demoId('school') },
        select: { name: true, homeroom: { select: { role: true, active: true } } },
      });
      expect(classes).toHaveLength(4);
      for (const c of classes) expect(c.homeroom).toEqual({ role: 'HOMEROOM', active: true });
    });

    it("boshqa maktab xodimlarining «o'qildi» belgilariga tegmaydi", async () => {
      const { school } = await createSchool(t.prisma, 'real-school');
      const staff = await createStaff(t.prisma, school.id, 'TEACHER', 'ustoz', []);
      await t.prisma.schoolNotificationRead.create({ data: { staffId: staff.id, key: 'x@2026-12-01T00:00:00.000Z' } });

      await demo.reset();

      expect(await t.prisma.schoolNotificationRead.count({ where: { staffId: staff.id } })).toBe(1);
    });

    it('parol muhitda yo\'q — tekshiruvchi hisobida parol yo\'q, kirib bo\'lmaydi', async () => {
      await demo.reset();
      jest.spyOn(settings, 'reviewerPassword').mockReturnValue(undefined);
      await demo.reset();
      expect(await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: demoId('staff:rahimova') } })).toMatchObject({ passwordHash: null });
      expect((await reviewerLogin('app-review', newDevice())).json().code).toBe('INVALID_CREDENTIALS');
    });

    it('parol almashtirilsa — eski parol bilan ochilgan tekshiruvchi sessiyalari yopiladi; o\'zgarmasa — qoladi', async () => {
      await demo.reset();
      const device = newDevice();
      const { sessionId } = (await reviewerLogin('app-review', device)).json() as { sessionId: string };
      const hash = (await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: demoId('staff:rahimova') } })).passwordHash;

      await demo.reset();
      expect(await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: demoId('staff:rahimova') } })).toMatchObject({ passwordHash: hash });
      expect(await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: sessionId } })).toMatchObject({ revokedAt: null });

      jest.spyOn(settings, 'reviewerPassword').mockReturnValue('Yangi-Demo-Parol-2027');
      await demo.reset();
      expect(await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: sessionId } })).toMatchObject({ revokedAt: expect.any(Date) });
    });

    it('7 kundan eski yopilgan yoki muddati o\'tgan sessiyalar tozalanadi', async () => {
      await demo.reset();
      const { sessionId } = (await reviewerLogin('app-review', newDevice())).json() as { sessionId: string };
      const old = new Date(Date.now() - 8 * 24 * 3_600_000);
      await t.prisma.schoolStaffSession.update({ where: { id: sessionId }, data: { revokedAt: old } });
      await demo.reset();
      expect(await t.prisma.schoolStaffSession.findUnique({ where: { id: sessionId } })).toBeNull();
    });

    it('tungi cron: o\'chiq bo\'lsa — hech narsa qilmaydi; yoqilgan bo\'lsa — tiklaydi', async () => {
      jest.spyOn(settings, 'enabled').mockReturnValue(false);
      await demo.handleCron();
      expect(await t.prisma.school.count()).toBe(0);

      jest.spyOn(settings, 'enabled').mockReturnValue(true);
      await demo.handleCron();
      expect(await t.prisma.school.count({ where: { isDemo: true } })).toBe(1);
    });
  });

  describe('do\'kon tekshiruvchilari (U05)', () => {
    beforeEach(() => demo.reset());

    it('ikki telefonda bir vaqtda — ikkala sessiya ham ishlaydi; /me — vakolatdagi 4 sinf', async () => {
      const phone = newDevice();
      const tablet = newDevice();
      const a = await reviewerLogin('app-review', phone);
      const b = await reviewerLogin('app-review', tablet, { device: { ...deviceBody(tablet), platform: 'IOS', name: 'iPad' } });
      expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
      expect(await t.prisma.schoolStaffSession.count({ where: { staffId: demoId('staff:rahimova'), channel: 'MOBILE', revokedAt: null } })).toBe(2);
      expect((await post('/auth/mobile/refresh', signedRefresh(phone, a.json().refreshToken))).statusCode).toBe(200);
      expect((await post('/auth/mobile/refresh', signedRefresh(tablet, b.json().refreshToken))).statusCode).toBe(200);

      const me = await get(a.json().accessToken, '/auth/me');
      expect(me.statusCode).toBe(200);
      expect((me.json().classes as unknown[]).length).toBe(4);
    });

    it('kirish jurnalda (ilovada 2FA hech kimda yo\'q — alohida belgi yo\'q); qurilma kaliti majburiy, xato parol — INVALID_CREDENTIALS', async () => {
      expect((await reviewerLogin('app-review', newDevice())).statusCode).toBe(200);
      const entry = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { action: 'auth.mobileLogin', actorId: demoId('staff:rahimova') } });
      expect(entry.params).not.toHaveProperty('withoutTotp');
      expect(entry.summary).not.toContain('2FA');
      expect((await reviewerLogin('app-review', { ...newDevice(), publicKey: 'kalit-emas' })).statusCode).toBe(400);
      expect((await reviewerLogin('app-review', newDevice(), { password: 'notogri-parol-123' })).json().code).toBe('INVALID_CREDENTIALS');
    });

    it('tekshiruvchi rahbar rolida ham parol bilan kiradi (demo maktabda panel 2FA si ham yo\'q) — rahbar qobig\'i', async () => {
      await t.prisma.schoolStaff.update({ where: { id: demoId('staff:rahimova') }, data: { role: 'ADMIN' } });
      const res = await reviewerLogin('app-review', newDevice());
      expect(res.statusCode).toBe(200);
      expect(res.json().me.shells).toContain('LEADER');
    });

    it('demo maktabdagi oddiy o\'qituvchi — ozodlik yo\'q: TOTP siz kiradi, lekin bitta telefon', async () => {
      const reviewer = await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: demoId('staff:rahimova') } });
      await t.prisma.schoolStaff.update({ where: { id: demoId('staff:tosheva') }, data: { username: 'tosheva', passwordHash: reviewer.passwordHash } });
      const first = await reviewerLogin('tosheva', newDevice());
      expect(first.statusCode).toBe(200);
      expect((await reviewerLogin('tosheva', newDevice())).statusCode).toBe(200);
      expect(await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: first.json().sessionId } })).toMatchObject({ revokedAt: expect.any(Date) });
    });

    it('haqiqiy maktabda `storeReviewer` qo\'yilib qolsa ham — bitta telefon; rahbar rolida — 403 LEADER_CODE_ONLY', async () => {
      const { school } = await createSchool(t.prisma, 'real-school');
      const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId: school.id } });
      const cls = await t.prisma.schoolClass.create({ data: { schoolId: school.id, grade: 8, letter: 'B', name: '8-B', shiftId: shift.id } });
      const staff = await createStaff(t.prisma, school.id, 'TEACHER', 'ustoz', [cls.id]);
      await t.prisma.schoolStaff.update({ where: { id: staff.id }, data: { storeReviewer: true } });
      const login = (device: Device) =>
        post('/auth/mobile/login', { school: 'real-school', username: 'ustoz', password: PASSWORD, device: deviceBody(device) });

      const first = await login(newDevice());
      expect(first.statusCode).toBe(200);
      expect((await login(newDevice())).statusCode).toBe(200);
      expect(await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: first.json().sessionId } })).toMatchObject({ revokedAt: expect.any(Date) });

      await t.prisma.schoolStaff.update({ where: { id: staff.id }, data: { role: 'ADMIN' } });
      expect((await login(newDevice())).json()).toMatchObject({ statusCode: 403, code: 'LEADER_CODE_ONLY' });
    });
  });

  describe('tekshiruvchi kontenti: xabarlar, bildirishnomalar, ish rasmlari', () => {
    type Thread = { id: string; status: string; unread: number; lastAuthor: string; preview: { text: string; topic: string | null } | null };
    type FeedItem = { id: string; kind: string; at: string; read: boolean };

    const token = async (username: string) => (await reviewerLogin(username, newDevice())).json().accessToken as string;
    const threads = async (tk: string) => (await get(tk, '/parent-threads?status=ALL')).json().items as Thread[];
    const feed = async (tk: string) => (await get(tk, '/notifications/feed')).json() as FeedItem[];
    const unreadAnnouncements = (items: FeedItem[]) => items.filter((n) => n.kind === 'STAFF_ANNOUNCEMENT' && !n.read);

    beforeEach(() => demo.reset());

    it.each(['app-review', 'play-review'])('%s: 3 yozishma (o\'qilmagan, javob berilgan, hal qilingan), matn ochiladi, mavzu bor', async (username) => {
      const tk = await token(username);

      const items = await threads(tk);
      expect(items).toHaveLength(3);
      expect(items.filter((x) => x.status === 'OPEN' && x.unread > 0)).toHaveLength(1);
      expect(items.filter((x) => x.status === 'OPEN' && x.unread === 0 && x.lastAuthor === 'STAFF')).toHaveLength(1);
      expect(items.filter((x) => x.status === 'RESOLVED')).toHaveLength(1);
      for (const x of items) {
        expect(x.preview?.topic).toEqual(expect.any(String));
        expect(x.preview?.text).toMatch(/[a-z]/i);
        expect(x.preview?.text.startsWith('v1.')).toBe(false);
      }
      expect((await get(tk, '/parent-threads/summary')).json()).toEqual({ unread: 1, open: 2 });

      const detail = (await get(tk, `/parent-threads/${items[0]!.id}`)).json() as { messages: { body: string }[] };
      expect(detail.messages.length).toBeGreaterThanOrEqual(1);
      expect(detail.messages.every((m) => m.body.length > 0 && !m.body.includes('{child}'))).toBe(true);
    });

    it("lenta: ota-ona xabari va 3 e'lon, bittasi o'qilmagan; o'qilganlik ertasi tiklashda qaytadi", async () => {
      const tk = await token('app-review');
      const before = await feed(tk);
      expect(before.filter((n) => n.kind === 'PARENT_MESSAGE' && !n.read)).toHaveLength(1);
      expect(before.filter((n) => n.kind === 'STAFF_ANNOUNCEMENT')).toHaveLength(3);
      expect(unreadAnnouncements(before)).toHaveLength(1);

      const unread = (await threads(tk)).find((x) => x.unread > 0)!;
      const authPost = (url: string) => t.app.inject({ method: 'POST', url: `/api/school${url}`, headers: { authorization: `Bearer ${tk}` } });
      expect((await authPost(`/parent-threads/${unread.id}/read`)).statusCode).toBe(200);
      expect((await authPost('/notifications/read-all')).statusCode).toBe(200);
      expect(unreadAnnouncements(await feed(tk))).toHaveLength(0);
      expect((await get(tk, '/parent-threads/summary')).json().unread).toBe(0);

      await demo.reset();
      expect(unreadAnnouncements(await feed(tk))).toHaveLength(1);
      expect((await get(tk, '/parent-threads/summary')).json()).toEqual({ unread: 1, open: 2 });
    });

    it('ish rasmlari: tekshirish ekranida imzolangan havola, proksi daftar sahifasini (PNG) beradi', async () => {
      const tk = await token('app-review');
      const res = await get(tk, `/learning/assignments/${demoHomeworkId('math-6b')}/submissions`);
      expect(res.statusCode).toBe(200);
      type Row = { submission: { photos: { url: string }[] } | null };
      const submitted = (res.json().students as Row[]).filter((s) => s.submission);
      expect(submitted.length).toBeGreaterThan(0);
      expect(submitted.every((s) => s.submission!.photos.length === 2)).toBe(true);

      const url = new URL(submitted[0]!.submission!.photos[0]!.url);
      const photo = await t.app.inject({ method: 'GET', url: url.pathname + url.search });
      expect(photo.statusCode).toBe(200);
      expect(photo.headers['content-type']).toBe('image/png');
      expect(sniffImage(photo.rawPayload)?.contentType).toBe('image/png');
      expect(photo.rawPayload.length).toBeLessThanOrEqual(200 * 1024);

      const english = await t.prisma.schoolHomeworkSubmission.findMany({
        where: { assignmentId: demoHomeworkId('eng-9a') },
        select: { photos: { select: { position: true, contentType: true } } },
      });
      expect(english.length).toBeGreaterThan(0);
      for (const s of english) expect(s.photos).toEqual([{ position: 0, contentType: 'image/png' }]);
    });

    it('tekshiruvchi — sinf rahbari: davomat belgilaydi, fan o\'qituvchisi sifatida uy ishi beradi', async () => {
      const me = (await get(await token('app-review'), '/auth/me')).json() as { staff: { role: string }; permissions: string[] };
      expect(me.staff.role).toBe('HOMEROOM');
      expect(me.permissions).toEqual(expect.arrayContaining(['attendance.mark', 'attendance.correct', 'learning.assign', 'inbox.parents']));
    });

    it('shifrlash xato bersa: tiklash muvaffaqiyatli, yozishmalarsiz', async () => {
      jest.spyOn(SchoolCryptoService.prototype, 'encrypt').mockImplementation(() => {
        throw new Error('bad key');
      });
      const result = await demo.reset();
      expect(result).toMatchObject({ threads: 0 });
      expect(await counts(result.schoolId)).toMatchObject({ threads: 0, messages: 0, notifications: 3 });
    });

    it("MinIO ishlamasa: tiklash muvaffaqiyatli, ishlar rasmsiz, yozishmalar va e'lonlar bor", async () => {
      jest.spyOn(storage, 'upload').mockRejectedValue(new Error('connect ECONNREFUSED'));
      const result = await demo.reset();
      expect(result).toMatchObject({ photos: 0, threads: 6 });
      expect(await counts(result.schoolId)).toMatchObject({ photos: 0, threads: 6, notifications: 3 });
    });

    it("SCHOOL_DATA_KEY yo'q: yozishmalarsiz, qolgani joyida", async () => {
      jest.spyOn(SchoolCryptoService.prototype, 'isConfigured').mockReturnValue(false);
      const result = await demo.reset();
      expect(result.threads).toBe(0);
      expect(await counts(result.schoolId)).toMatchObject({ threads: 0, messages: 0, notifications: 3 });
      expect(result.photos).toBeGreaterThan(0);
    });
  });

  it('admin ro\'yxati: demo maktab ko\'rinadi, `isDemo` belgisi bilan', async () => {
    await demo.reset();
    const admin = await createModerator(t.prisma, ['manage_schools']);
    const res = await t.app.inject({ method: 'GET', url: '/api/admin/schools', headers: { authorization: `Bearer ${admin.token}` } });
    expect(res.statusCode).toBe(200);
    expect(res.json().items).toEqual([expect.objectContaining({ code: DEMO_SCHOOL_CODE, isDemo: true })]);
  });
});
