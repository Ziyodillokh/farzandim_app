// Xodim pushlarini yetkazish (TZ P18, U41–U43): maktab sokin soatlari va o'qituvchining o'z sozlamasi; dispetcher —
// shoshilinch darhol, qolgani joriy dars tugaganda, sokin vaqtdagilar ertalabki yig'mada, kunlik chegara, birlashtirish.
// Push matnida faqat toifa va sinf.

import { SchoolTokensService } from '../../src/school/auth/school-tokens.service';
import { StaffPushDispatcher } from '../../src/school/staff-notify/staff-push-dispatcher.service';
import { StaffPushInput, StaffPushQueueService } from '../../src/school/staff-notify/staff-push-queue.service';
import { resetDb } from './db';
import { at, DAY, seedWorld, Session, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

const NEXT_DAY = '2026-10-21'; // chorshanba
const TOKEN = 'push-token-teacher';
const lesson = (weekday: number, periodNo: number, subject: string) => ({ weekday, periodNo, subject });

describe('School staff push delivery (P18)', () => {
  let t: TestApp;
  let w: World;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    w = await seedWorld(t);
    // 8-B matematika o'qituvchisi: seshanba 1, 2, 4-darslar (08:00–08:45, 08:55–09:40, 10:55–11:40), chorshanba 1-dars.
    await t.prisma.schoolStaff.update({ where: { id: w.teacher.staffId }, data: { fullName: 'Tosheva Malika' } });
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { subject: 'MATH' } });
    const put = await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classB}`, {
      lessons: [lesson(2, 1, 'math'), lesson(2, 2, 'math'), lesson(2, 3, 'english'), lesson(2, 4, 'math'), lesson(3, 1, 'math')],
    });
    expect(put.statusCode).toBe(200);
  });

  afterAll(() => t.close());

  async function phone(staffId: string, pushToken: string | null = TOKEN): Promise<Session> {
    const staff = await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staffId } });
    const session = await t.prisma.schoolStaffSession.create({
      data: { schoolId: staff.schoolId, staffId, channel: 'MOBILE', tokenHash: `push-${staffId}`, pushToken, expiresAt: new Date(Date.now() + 3_600_000) },
    });
    const token = t.app.get(SchoolTokensService).signAccess({ sub: staffId, sch: staff.schoolId, sid: session.id, tv: staff.tokenVersion });
    return { token, staffId };
  }

  const enqueue = (over: Partial<StaffPushInput> = {}) =>
    t.app.get(StaffPushQueueService).enqueue({
      schoolId: w.schoolId,
      staffId: w.teacher.staffId,
      kind: 'PARENT_MESSAGE',
      urgency: 'NEXT_BREAK',
      classId: w.classB,
      dedupeKey: 'PARENT_MESSAGE:thread-1',
      data: { threadId: 'thread-1' },
      ...over,
    });
  const dispatch = (day: string, hhmm: string) => t.app.get(StaffPushDispatcher).dispatchDue(at(day, hhmm));
  const pushes = () => t.fcm.sent.filter((s) => s.tokens?.includes(TOKEN)).map((s) => s.payload);
  const statuses = async () => (await t.prisma.schoolStaffPushQueue.findMany({ orderBy: { createdAt: 'asc' } })).map((q) => q.status);

  describe('quiet hours settings', () => {
    it('the school default; settings.manage changes it (audited); others may not; bad times are refused', async () => {
      expect((await schoolReq(t, w.director, 'GET', '/settings/notifications')).json()).toEqual({
        quietFrom: '19:00',
        quietTo: '07:30',
        quietSunday: true,
        quietHolidays: true,
      });
      const body = { quietFrom: '20:00', quietTo: '07:00', quietSunday: true, quietHolidays: false };
      const put = await schoolReq(t, w.director, 'PUT', '/settings/notifications', body);
      expect(put.statusCode).toBe(200);
      expect(put.json()).toEqual(body);
      expect(await t.prisma.schoolAuditLog.count({ where: { action: 'notifyPolicy.update' } })).toBe(1);

      expect((await schoolReq(t, w.teacher, 'PUT', '/settings/notifications', body)).statusCode).toBe(403);
      expect((await schoolReq(t, w.homeroom, 'GET', '/settings/notifications')).statusCode).toBe(403);
      expect((await schoolReq(t, w.director, 'PUT', '/settings/notifications', { ...body, quietTo: '20:00' })).statusCode).toBe(400);
      expect((await schoolReq(t, w.director, 'PUT', '/settings/notifications', { ...body, quietFrom: '24:00' })).statusCode).toBe(400);
    });

    it("the teacher's own settings (also from the phone) never change the school policy", async () => {
      const mobile = await phone(w.teacher.staffId);
      expect((await schoolReq(t, mobile, 'GET', '/me/notify-prefs')).json()).toEqual({
        school: { quietFrom: '19:00', quietTo: '07:30', quietSunday: true, quietHolidays: true },
        prefs: {},
      });
      const prefs = { quietFrom: '18:00', quietTo: '08:00', urgentDuringQuiet: true };
      const put = await schoolReq(t, mobile, 'PUT', '/me/notify-prefs', prefs);
      expect(put.statusCode).toBe(200);
      expect(put.json()).toMatchObject({ prefs });
      expect((await schoolReq(t, w.director, 'GET', '/settings/notifications')).json()).toMatchObject({ quietFrom: '19:00' });
      expect((await schoolReq(t, mobile, 'PUT', '/me/notify-prefs', { quietFrom: '18:00' })).statusCode).toBe(400);
      expect((await schoolReq(t, mobile, 'PUT', '/me/notify-prefs', { quietFrom: '18:00', quietTo: '08:00', extra: 1 })).statusCode).toBe(400);
    });
  });

  describe('dispatcher', () => {
    beforeEach(async () => {
      await phone(w.teacher.staffId);
    });

    afterEach(() => jest.restoreAllMocks());

    it('NOW goes right away, even during a lesson; the text is only the category and the class', async () => {
      await enqueue({ kind: 'EARLY_EXIT', urgency: 'NOW', dedupeKey: 'EARLY_EXIT:e1', data: { earlyExitId: 'e1' } });
      await dispatch(DAY, '08:20');

      expect(pushes()).toEqual([
        {
          title: 'Erta ketish so‘rovi',
          body: '8-B',
          androidChannelId: 'ustoz_early_exit',
          data: { earlyExitId: 'e1', classId: w.classB, type: 'STAFF_PUSH', kind: 'EARLY_EXIT', count: '1' },
        },
      ]);
      expect(JSON.stringify(pushes())).not.toContain('Tosheva');
    });

    it('NEXT_BREAK waits for the end of the current lesson; repeats are merged into one push', async () => {
      await enqueue();
      await enqueue();
      await dispatch(DAY, '08:20');
      expect(pushes()).toEqual([]);

      await dispatch(DAY, '08:46');
      expect(pushes()).toHaveLength(1);
      expect(pushes()[0]).toMatchObject({ title: 'Ota-onadan yangi xabar', body: '8-B · 2 ta', data: { count: '2', threadId: 'thread-1' } });
      expect(await statuses()).toEqual(['SENT']);

      await dispatch(DAY, '08:47');
      expect(pushes()).toHaveLength(1);
    });

    it("a substitution moves the lesson: the substitute's NEXT_BREAK waits, the replaced teacher's goes right away", async () => {
      // Bugun 8-B 4-dars (10:55–11:40) — w.teacher o'rniga sinf rahbari (o'zining dars yuklamasi yo'q).
      await t.prisma.schoolSubstitution.create({ data: { schoolId: w.schoolId, classId: w.classB, date: DAY, periodNo: 4, staffId: w.homeroom.staffId } });
      await phone(w.homeroom.staffId, 'homeroom-token');
      await enqueue();
      await enqueue({ staffId: w.homeroom.staffId, dedupeKey: 'PARENT_MESSAGE:thread-2', data: { threadId: 'thread-2' } });
      const sentTo = () => t.fcm.sent.flatMap((s) => s.tokens ?? []);

      await dispatch(DAY, '11:00');
      expect(sentTo()).toEqual([TOKEN]);

      await dispatch(DAY, '11:41');
      expect(sentTo()).toEqual([TOKEN, 'homeroom-token']);
    });

    it('quiet hours: everything is held and goes out as ONE morning digest after 07:30, before the first lesson', async () => {
      await enqueue();
      await enqueue({ kind: 'EARLY_EXIT', urgency: 'NOW', dedupeKey: 'EARLY_EXIT:e1' });
      await dispatch(DAY, '20:00');
      expect(pushes()).toEqual([]);
      expect(await statuses()).toEqual(['HELD', 'HELD']);

      await dispatch(NEXT_DAY, '07:00');
      expect(pushes()).toEqual([]);

      await dispatch(NEXT_DAY, '07:40');
      expect(pushes()).toEqual([
        {
          title: 'Ertalabki yig‘ma',
          body: 'Ota-onadan yangi xabar: 1 · Erta ketish so‘rovi: 1',
          androidChannelId: 'ustoz_digest',
          data: { type: 'STAFF_DIGEST' },
        },
      ]);
      expect(await statuses()).toEqual(['DIGESTED', 'DIGESTED']);
    });

    it("the teacher's personal consent lets only NOW through in quiet hours; a school holiday is quiet all day", async () => {
      await t.prisma.schoolStaff.update({ where: { id: w.teacher.staffId }, data: { notifyPrefs: { urgentDuringQuiet: true } } });
      await enqueue({ kind: 'EARLY_EXIT', urgency: 'NOW', dedupeKey: 'EARLY_EXIT:e1' });
      await enqueue();
      await dispatch(DAY, '20:00');
      expect(pushes().map((p) => p.title)).toEqual(['Erta ketish so‘rovi']);
      expect(await statuses()).toEqual(['SENT', 'HELD']);

      await t.prisma.schoolStaffPushQueue.deleteMany();
      await t.prisma.schoolHoliday.create({ data: { schoolId: w.schoolId, date: DAY, name: 'Bayram' } });
      await enqueue({ dedupeKey: 'PARENT_MESSAGE:thread-2' });
      await dispatch(DAY, '12:30');
      expect(await statuses()).toEqual(['HELD']);
    });

    it('at most 8 non-urgent pushes a day; the rest wait for the NEXT morning digest', async () => {
      for (let i = 0; i < 9; i++) await enqueue({ dedupeKey: `PARENT_MESSAGE:thread-${i}` });
      await dispatch(DAY, '12:30');
      expect(pushes()).toHaveLength(8);
      expect((await statuses()).filter((s) => s === 'HELD')).toHaveLength(1);

      await dispatch(DAY, '13:00');
      expect(pushes()).toHaveLength(8);

      await dispatch(NEXT_DAY, '07:40');
      expect(pushes()).toHaveLength(9);
      expect(pushes()[8]).toMatchObject({ title: 'Ertalabki yig‘ma', body: 'Ota-onadan yangi xabar: 1' });
    });

    it('a failed FCM call is retried at the next minute (also a failed digest); nothing is lost', async () => {
      const fcmSend = jest.spyOn(t.fcm, 'sendPush');
      fcmSend.mockRejectedValueOnce(new Error('unavailable'));
      await enqueue();
      await dispatch(DAY, '12:30');
      expect(await statuses()).toEqual(['PENDING']);

      fcmSend.mockResolvedValueOnce({ sent: 0, failed: 1, invalidTokens: [] });
      await dispatch(DAY, '12:31');
      expect(await statuses()).toEqual(['PENDING']);

      await dispatch(DAY, '12:32');
      expect(await statuses()).toEqual(['SENT']);
      expect(pushes()).toHaveLength(1);

      await t.prisma.schoolStaffPushQueue.deleteMany();
      await enqueue({ dedupeKey: 'PARENT_MESSAGE:thread-2' });
      await dispatch(DAY, '20:00');
      fcmSend.mockRejectedValueOnce(new Error('unavailable'));
      await dispatch(NEXT_DAY, '07:40');
      expect(await statuses()).toEqual(['HELD']);
      await dispatch(NEXT_DAY, '07:41');
      expect(await statuses()).toEqual(['DIGESTED']);
    });

    it('enqueue merges atomically: inside a transaction and in parallel; NOW releases a held item', async () => {
      const queue = t.app.get(StaffPushQueueService);
      const input = {
        schoolId: w.schoolId,
        staffId: w.teacher.staffId,
        kind: 'PARENT_MESSAGE' as const,
        urgency: 'NEXT_BREAK' as const,
        classId: w.classB,
        dedupeKey: 'PARENT_MESSAGE:thread-1',
      };
      await t.prisma.$transaction(async (tx) => {
        await queue.enqueue(input, tx);
        await queue.enqueue(input, tx);
      });
      await Promise.all([queue.enqueue(input), queue.enqueue(input), queue.enqueue(input)]);
      expect(await t.prisma.schoolStaffPushQueue.findMany({ select: { count: true, status: true } })).toEqual([{ count: 5, status: 'PENDING' }]);

      // Sokin vaqtda ushlangan; o'qituvchi rozi — shoshilinch takror uni ozod qiladi va darhol ketadi.
      await t.prisma.schoolStaff.update({ where: { id: w.teacher.staffId }, data: { notifyPrefs: { urgentDuringQuiet: true } } });
      await dispatch(DAY, '20:00');
      expect(await statuses()).toEqual(['HELD']);
      await queue.enqueue({ ...input, urgency: 'NOW' });
      await dispatch(DAY, '20:01');
      expect(await statuses()).toEqual(['SENT']);
      expect(pushes()[0]).toMatchObject({ body: '8-B · 6 ta' });
    });

    it('enqueue refuses data that is not a few short string ids', async () => {
      const bad = { data: { threadId: 1 } as unknown as Record<string, string> };
      await expect(enqueue(bad)).rejects.toThrow();
      await expect(enqueue({ data: { note: 'x'.repeat(200) } })).rejects.toThrow();
      expect(await t.prisma.schoolStaffPushQueue.count()).toBe(0);
    });

    it('a teacher without a connected phone: the item is dropped, nothing is sent', async () => {
      await t.prisma.schoolStaffSession.updateMany({ where: { staffId: w.teacher.staffId }, data: { pushToken: null } });
      await enqueue();
      await dispatch(DAY, '12:30');
      expect(t.fcm.sent).toEqual([]);
      expect(await statuses()).toEqual(['DROPPED']);
    });
  });
});
