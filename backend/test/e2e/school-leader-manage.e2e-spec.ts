// «Boshqaruv» (D10–D15) — rahbar telefonidagi qo'shimchalar: favqulodda holatda ota-onalarga xabar (ixtiyoriy, xatosi
// yoqishni buzmaydi, takrorlanmaydi), istisnoni bekor qilish (qayta tasdiq bilan), o'quvchi kartasida kod, bugungi kirish va
// vasiy ilovadami, karta bloklanganda ulangan ota-onaga push, xodimlarning «bugun ilovada» umumiy soni. Kutilgan natija —
// TZ va dizayn jadvalidan (servis kodi emas).

import { AnnouncementSendService } from '../../src/school/comms/announcement-send.service';
import { EMERGENCY_PARENT_TITLE } from '../../src/school/school-mode/school-mode-control.service';
import { resetDb } from './db';
import { at, DAY, mobileSessionFor, seedWorld, Session, setNow, World } from './school-attendance-fixtures';
import { Device, newDevice, stepUpHeader } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

type Method = 'GET' | 'POST';
interface SendOptions {
  device?: Device;
  key?: string;
}

const PARENT_TEXT = 'Bolalar xavfsiz joyda';

describe('«Boshqaruv» — rahbar telefoni (D10–D15)', () => {
  let t: TestApp;
  let w: World;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    setNow(t, at(DAY, '09:00'));
    t.fcm.reset();
  });

  afterAll(() => t.close());

  const leaderPhone = async (staffId: string) => {
    const device = newDevice();
    return { device, session: await mobileSessionFor(t, staffId, { mfa: true, devicePublicKey: device.publicKey }) };
  };

  const send = (s: Session, method: Method, url: string, payload?: object, options: SendOptions = {}) =>
    t.app.inject({
      method,
      url: `/api/school${url}`,
      headers: {
        authorization: `Bearer ${s.token}`,
        ...(options.device && { 'x-step-up': stepUpHeader(options.device, s.sessionId!, method, `/api/school${url.split('?')[0]}`) }),
        ...(options.key && { 'idempotency-key': options.key }),
      },
      ...(payload && { payload }),
    });

  /** E'lon push'i fonda ketadi — kelguncha kutiladi (test tugagach baza tozalanmasin). */
  const waitForPushes = async (userId: string, count: number) => {
    for (let i = 0; i < 50 && t.fcm.pushesTo(userId).length < count; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return t.fcm.pushesTo(userId);
  };

  describe('favqulodda holat — ota-onalarga xabar (D11)', () => {
    it('xabar bilan: rejim yoqiladi, shoshilinch e\'lon ota-onaga darhol; o\'sha kalit bilan qayta — saqlangan javob, ikkinchi e\'lon yo\'q', async () => {
      const { session } = await leaderPhone(w.director.staffId);
      const payload = { scope: 'SCHOOL', reason: 'Evakuatsiya', parentMessage: PARENT_TEXT };

      const first = await send(session, 'POST', '/school-mode/emergency', payload, { key: 'idem-emergency-0001' });
      expect(first.statusCode).toBe(200);
      expect(first.json()).toMatchObject({
        active: true,
        scope: 'SCHOOL',
        parentMessage: { status: 'SENT', announcementId: expect.any(String), recipients: 2 },
      });
      const pushes = await waitForPushes(w.parent.userId, 1);
      expect(pushes).toHaveLength(1);
      expect(pushes[0]!.body).toContain(PARENT_TEXT);

      const again = await send(session, 'POST', '/school-mode/emergency', payload, { key: 'idem-emergency-0001' });
      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual(first.json());
      expect(await t.prisma.schoolAnnouncement.count()).toBe(1);

      const announcement = await t.prisma.schoolAnnouncement.findFirstOrThrow();
      expect(announcement).toMatchObject({ title: EMERGENCY_PARENT_TITLE, body: PARENT_TEXT, priority: 'IMPORTANT', status: 'SENT' });
      expect(announcement.audience).toMatchObject({ kind: 'SCHOOL' });
      const audit = await t.prisma.schoolAuditLog.findMany({ where: { action: { in: ['emergency.on', 'announcement.send'] } }, select: { action: true, channel: true } });
      expect(audit.map((a) => a.action).sort()).toEqual(['announcement.send', 'emergency.on']);
      expect(audit.every((a) => a.channel === 'MOBILE')).toBe(true);
      expect(t.fcm.pushesTo(w.parent.userId)).toHaveLength(1);
    });

    it('sinf bo\'yicha: xabar faqat shu sinflar ota-onalariga (boshqa sinf ota-onasiga push yo\'q)', async () => {
      const { session } = await leaderPhone(w.admin.staffId);
      const res = await send(session, 'POST', '/school-mode/emergency', { scope: 'CLASS', classIds: [w.classB], reason: 'Evakuatsiya', parentMessage: PARENT_TEXT });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ active: true, classIds: [w.classB], parentMessage: { status: 'SENT', recipients: 0 } });
      const announcement = await t.prisma.schoolAnnouncement.findFirstOrThrow();
      expect(announcement.audience).toMatchObject({ kind: 'CLASSES', classIds: [w.classB] });
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(t.fcm.pushesTo(w.parent.userId)).toHaveLength(0);
    });

    it('xabar yuborilmasa ham rejim yoqilgan qoladi: natija FAILED, jurnalda qayd', async () => {
      const spy = jest.spyOn(t.app.get(AnnouncementSendService), 'send').mockRejectedValueOnce(new Error('send down'));
      try {
        const { session } = await leaderPhone(w.director.staffId);
        const res = await send(session, 'POST', '/school-mode/emergency', { scope: 'SCHOOL', reason: 'Evakuatsiya', parentMessage: PARENT_TEXT });
        expect(res.statusCode).toBe(200);
        expect(res.json()).toMatchObject({ active: true, parentMessage: { status: 'FAILED', announcementId: null, recipients: 0 } });
      } finally {
        spy.mockRestore();
      }
      expect(await t.prisma.schoolEmergency.findUniqueOrThrow({ where: { schoolId: w.schoolId } })).toMatchObject({ active: true });
      expect(await t.prisma.schoolAuditLog.findFirst({ where: { action: 'emergency.parentMessage' }, select: { channel: true, params: true } })).toEqual({
        channel: 'MOBILE',
        params: { variant: 'failed' },
      });
    });

    it('xabarsiz — avvalgidek (e\'lon yo\'q, javobda parentMessage yo\'q); bo\'sh yoki 300 dan uzun matn — 400', async () => {
      const { session } = await leaderPhone(w.director.staffId);
      const plain = await send(session, 'POST', '/school-mode/emergency', { scope: 'SCHOOL', reason: 'Evakuatsiya' });
      expect(plain.statusCode).toBe(200);
      expect(plain.json()).not.toHaveProperty('parentMessage');
      expect(await t.prisma.schoolAnnouncement.count()).toBe(0);
      for (const parentMessage of ['', 'x'.repeat(301)]) {
        const bad = await send(session, 'POST', '/school-mode/emergency', { scope: 'SCHOOL', reason: 'Evakuatsiya', parentMessage });
        expect(bad.statusCode).toBe(400);
      }
    });
  });

  it('istisnoni bekor qilish: imzosiz — STEP_UP_REQUIRED; imzo bilan — darhol, jurnalda MOBILE; ikkinchi marta — 409', async () => {
    const { device, session } = await leaderPhone(w.admin.staffId);
    const now = Date.now();
    const exception = await t.prisma.schoolModeException.create({
      data: {
        schoolId: w.schoolId,
        studentId: w.vali,
        classId: w.classA,
        from: new Date(now - 3_600_000),
        until: new Date(now + 3_600_000),
        reason: 'Shifokor qabuli',
        byStaffId: w.director.staffId,
      },
    });
    const url = `/school-mode/exceptions/${exception.id}/revoke`;

    const list = await send(session, 'GET', '/school-mode/exceptions');
    expect(list.json().items).toEqual([expect.objectContaining({ id: exception.id, studentName: 'Aliyev Vali', className: '7-A', status: 'ACTIVE' })]);

    expect((await send(session, 'POST', url)).json()).toMatchObject({ code: 'STEP_UP_REQUIRED' });
    const ok = await send(session, 'POST', url, undefined, { device, key: 'idem-revoke-0001' });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ id: exception.id, revokedAt: expect.any(String) });
    expect(await t.prisma.schoolAuditLog.findFirst({ where: { action: 'exception.revoke', entityId: exception.id }, select: { channel: true } })).toEqual({ channel: 'MOBILE' });
    expect((await send(session, 'POST', url, undefined, { device, key: 'idem-revoke-0002' })).statusCode).toBe(409);
    expect((await send(session, 'GET', '/school-mode/exceptions')).json().items).toEqual([]);
  });

  describe("o'quvchi kartasi (D15)", () => {
    const card = async (s: Session, studentId: string) => (await send(s, 'GET', `/leader/students/${studentId}`)).json();

    it('bugungi kirish: karta, navbatchi (kod bilan), qo\'lda belgi yoki kirmagan; vasiy ilovadami', async () => {
      const { session } = await leaderPhone(w.director.staffId);
      const arrive = async (studentId: string, classId: string, source: 'CARD' | 'KIOSK', time: string) => {
        await t.prisma.schoolAttendanceEvent.create({ data: { schoolId: w.schoolId, date: DAY, at: at(DAY, time), studentId, classId, kind: 'IN', source } });
        await t.prisma.schoolAttendance.create({ data: { schoolId: w.schoolId, date: DAY, studentId, classId, status: 'PRESENT', inAt: time, source } });
      };
      await arrive(w.vali, w.classA, 'CARD', '08:12');
      await arrive(w.bek, w.classB, 'KIOSK', '08:41');

      const vali = await card(session, w.vali);
      expect(vali).toMatchObject({ studentCode: expect.stringMatching(/^P-\d+$/), entryToday: { time: '08:12', method: 'CARD' } });
      expect(vali.guardians).toEqual([expect.objectContaining({ inApp: true })]);
      expect((await card(session, w.bek)).entryToday).toEqual({ time: '08:41', method: 'KIOSK' });

      const malika = await card(session, w.malika);
      expect(malika.entryToday).toBeNull();
      expect(malika.guardians).toEqual([expect.objectContaining({ fullName: 'Karimov Anvar', inApp: false })]);

      // Admin telefoni qo'lda belgilaydi (kartasiz) — kirish «qo'lda».
      setNow(t, at(DAY, '09:05'));
      const admin = await mobileSessionFor(t, w.admin.staffId, { mfa: true });
      expect((await send(admin, 'POST', '/attendance/mark', { studentId: w.malika, status: 'PRESENT' })).statusCode).toBeLessThan(300);
      expect((await card(session, w.malika)).entryToday).toEqual({ time: '09:05', method: 'MANUAL' });
    });

    it("hub yig'masi: o'quvchilar va faol kartasizlar soni", async () => {
      const { session } = await leaderPhone(w.admin.staffId);
      await t.prisma.schoolCard.create({ data: { schoolId: w.schoolId, studentId: w.vali, uid: '04AA', kind: 'UID', number: '1000000002' } });
      await t.prisma.schoolCard.create({ data: { schoolId: w.schoolId, studentId: w.bek, uid: '04BB', kind: 'UID', number: '1000000003', status: 'LOST' } });
      expect((await send(session, 'GET', '/leader/students/summary')).json()).toEqual({ total: 3, withoutCard: 2 });
    });

    it('karta bloklanganda ilovaga ulangan ota-onaga push (SMS emas); ulanmagan vasiyga — hech narsa', async () => {
      const { device, session } = await leaderPhone(w.director.staffId);
      const valiCard = await t.prisma.schoolCard.create({ data: { schoolId: w.schoolId, studentId: w.vali, uid: '04CC', kind: 'UID', number: '1000000004' } });
      const malikaCard = await t.prisma.schoolCard.create({ data: { schoolId: w.schoolId, studentId: w.malika, uid: '04DD', kind: 'UID', number: '1000000005' } });

      const blockVali = await send(session, 'POST', `/cards/${valiCard.id}/block`, { reason: 'LOST' }, { device, key: 'idem-card-0001' });
      expect(blockVali.statusCode).toBe(200);
      const pushes = t.fcm.pushesTo(w.parent.userId);
      expect(pushes).toHaveLength(1);
      expect(pushes[0]).toMatchObject({ title: 'Maktab kartasi bloklandi', data: { type: 'school_card', studentId: w.vali, status: 'LOST' } });
      expect(pushes[0]!.body).toContain('09:00');

      // Allaqachon bloklangan karta — holat o'zgarmaydi, ikkinchi xabar yo'q.
      expect((await send(session, 'POST', `/cards/${valiCard.id}/block`, { reason: 'LOST' }, { device, key: 'idem-card-0002' })).statusCode).toBe(200);
      expect(t.fcm.pushesTo(w.parent.userId)).toHaveLength(1);

      expect((await send(session, 'POST', `/cards/${malikaCard.id}/block`, { reason: 'BLOCKED' }, { device, key: 'idem-card-0003' })).statusCode).toBe(200);
      expect(t.fcm.sent).toHaveLength(1);
    });
  });

  it("xodimlar: «bugun ilovada» — bugun telefonda ishlatilgan sessiyalar soni (umumiy, bir kishi emas)", async () => {
    const { session } = await leaderPhone(w.director.staffId);
    const stale = await mobileSessionFor(t, w.teacher.staffId, { mfa: false });
    await t.prisma.schoolStaffSession.update({ where: { id: stale.sessionId! }, data: { lastUsedAt: new Date(Date.now() - 2 * 86_400_000) } });

    const body = (await send(session, 'GET', '/leader/staff')).json();
    expect(body.summary).toMatchObject({ inAppToday: 1, connected: 2 });
    expect(Object.keys(body.items[0]).sort()).toEqual(['active', 'appConnected', 'classNames', 'fullName', 'id', 'position', 'role']);
  });
});
