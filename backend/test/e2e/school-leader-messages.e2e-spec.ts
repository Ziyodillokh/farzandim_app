// TZ U15, U16, U55 (R4a): ota-ona xabarlari «Parvoz Ustoz»da — faqat o'z suhbatlari; «Rahbariyatga bildirish» — adresat
// bitta suhbatni direktor bilan ulashadi (auditda, direktorga push tanaffusda); direktor ulashilgan suhbatni ko'radi, javob
// yozadi (ota-onaga va ustozga muallif ismi bilan ko'rinadi) va «hal qilindi» deydi. Boshqa hech kim ko'rmaydi.

import { findNeverOnMobileKey } from '../../src/school/auth/mobile-response.interceptor';
import { resetDb } from './db';
import { mobileSessionFor, seedWorld, Session, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { parentCall } from './school-comms-fixtures';
import { createTestApp, TestApp } from './test-app';

type Thread = { id: string; status: string; unread: number; escalatedAt: string | null; messages: Array<{ author: string; body: string; byName: string | null }> };

describe('Ota-ona xabarlari telefonda va «Rahbariyatga bildirish» (TZ U15, U16, U55)', () => {
  let t: TestApp;
  let w: World;
  let homeroom: Session;
  let director: Session;
  let parentApi: ReturnType<typeof parentCall>;

  beforeAll(async () => {
    t = await createTestApp();
    parentApi = parentCall(t.app);
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    w = await seedWorld(t);
    homeroom = await mobileSessionFor(t, w.homeroom.staffId, { mfa: true });
    director = await mobileSessionFor(t, w.director.staffId, { mfa: true });
  });

  afterAll(() => t.close());

  /** Vali onasi yozadi (`staffId` — kontaktlardan biri: sinf rahbari yoki direktor). */
  const start = async (staffId: string) => {
    const res = await parentApi(w.parent.token, 'POST', '/threads', { staffId, studentId: w.vali, topic: 'ABSENCE', body: 'Ertaga farzandim kelmaydi' });
    expect(res.statusCode).toBe(201);
    return res.json() as { id: string };
  };

  it("ustoz telefonida faqat o'z suhbatlari: ro'yxat, o'qish, javob, ✓; boshqa xodimniki — 404; javobda maxfiy kalit yo'q", async () => {
    const thread = await start(w.homeroom.staffId);
    const list = await schoolReq(t, homeroom, 'GET', '/parent-threads');
    expect(list.statusCode).toBe(200);
    expect(list.json()).toMatchObject({ items: [{ id: thread.id, unread: 1, escalatedAt: null }], counts: { unread: 1, open: 1 } });
    expect(findNeverOnMobileKey(list.json())).toBeNull();

    const teacher = await mobileSessionFor(t, w.teacher.staffId, { mfa: true });
    expect((await schoolReq(t, teacher, 'GET', `/parent-threads/${thread.id}`)).statusCode).toBe(404);

    expect((await schoolReq(t, homeroom, 'POST', `/parent-threads/${thread.id}/read`)).statusCode).toBe(200);
    const reply = await schoolReq(t, homeroom, 'POST', `/parent-threads/${thread.id}/messages`, { body: 'Rahmat, qabul qildim' });
    expect(reply.statusCode).toBe(201);
    expect((reply.json() as Thread).messages.map((m) => [m.author, m.byName])).toEqual([
      ['PARENT', null],
      ['STAFF', null],
    ]);
    expect((await schoolReq(t, homeroom, 'POST', `/parent-threads/${thread.id}/status`, { status: 'RESOLVED' })).json()).toMatchObject({ status: 'RESOLVED' });
  });

  it("bildirish: adresat ulashadi — auditda, direktorga push navbatda; takror — o'zgarishsiz; boshqa xodim — 404; direktorning o'z suhbati — 409", async () => {
    const thread = await start(w.homeroom.staffId);
    const escalate = (s: Session, id = thread.id) => schoolReq(t, s, 'POST', `/parent-threads/${id}/escalate`);

    const first = await escalate(homeroom);
    expect(first.statusCode).toBe(200);
    expect((first.json() as Thread).escalatedAt).toEqual(expect.any(String));
    expect((await escalate(homeroom)).statusCode).toBe(200);
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'parentThread.escalate', entityId: thread.id } })).toBe(1);
    // Qulf ekranida faqat toifa: sinf ham yo'q.
    expect(await t.prisma.schoolStaffPushQueue.findMany({ where: { kind: 'THREAD_ESCALATED' }, select: { staffId: true, urgency: true, classId: true, data: true } })).toEqual([
      { staffId: w.director.staffId, urgency: 'NEXT_BREAK', classId: null, data: { threadId: thread.id } },
    ]);
    // Ota-ona ham ko'radi: suhbat rahbariyatga bildirilgan.
    expect((await parentApi(w.parent.token, 'GET', `/threads/${thread.id}`)).json()).toMatchObject({ escalatedAt: expect.any(String) });

    const teacher = await mobileSessionFor(t, w.teacher.staffId, { mfa: true });
    expect((await escalate(teacher)).statusCode).toBe(404);
    const own = await start(w.director.staffId);
    expect((await escalate(director, own.id)).statusCode).toBe(409);
  });

  it("direktor: faqat bildirilganlari; javob ota-onaga va ustozga ism bilan; ✓ ustozga ham ko'rinadi; admin — 403; ustoz — MOBILE_LEADER_ONLY", async () => {
    const shared = await start(w.homeroom.staffId);
    const own = await start(w.director.staffId);
    await schoolReq(t, homeroom, 'POST', `/parent-threads/${shared.id}/read`);
    await schoolReq(t, homeroom, 'POST', `/parent-threads/${shared.id}/escalate`);

    const list = (await schoolReq(t, director, 'GET', '/leader/escalations')).json();
    expect(list).toMatchObject({ items: [{ id: shared.id, teacher: { id: w.homeroom.staffId } }], counts: { open: 1 } });
    expect(list.items[0]).not.toHaveProperty('unread');
    expect((await schoolReq(t, director, 'GET', `/leader/escalations/${own.id}`)).statusCode).toBe(404);

    const body = 'Direktor: ertaga uchrashamiz';
    const replied = await schoolReq(t, director, 'POST', `/leader/escalations/${shared.id}/messages`, { body, clientMessageId: 'dir-0001' });
    expect(replied.statusCode).toBe(201);
    const directorName = (await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: w.director.staffId } })).fullName;
    expect((replied.json() as Thread).messages.at(-1)).toMatchObject({ author: 'STAFF', byName: directorName });
    // Takroriy yuborish ikkinchi xabar yaratmaydi.
    await schoolReq(t, director, 'POST', `/leader/escalations/${shared.id}/messages`, { body, clientMessageId: 'dir-0001' });
    expect(await t.prisma.schoolParentMessage.count({ where: { threadId: shared.id } })).toBe(2);

    const parentView = (await parentApi(w.parent.token, 'GET', `/threads/${shared.id}`)).json() as Thread;
    expect(parentView.messages.at(-1)).toMatchObject({ body, byName: directorName });
    expect(t.fcm.pushesTo(w.parent.userId).some((p) => p.body?.includes('ertaga uchrashamiz'))).toBe(true);
    const teacherView = (await schoolReq(t, homeroom, 'GET', `/parent-threads/${shared.id}`)).json() as Thread;
    expect(teacherView).toMatchObject({ unread: 1 });
    expect(teacherView.messages.at(-1)).toMatchObject({ byName: directorName });

    expect((await schoolReq(t, director, 'POST', `/leader/escalations/${shared.id}/resolve`)).json()).toMatchObject({ status: 'RESOLVED' });
    expect((await schoolReq(t, homeroom, 'GET', `/parent-threads/${shared.id}`)).json()).toMatchObject({ status: 'RESOLVED' });
    expect(await t.prisma.schoolAuditLog.count({ where: { action: { in: ['parentThread.leaderReply', 'parentThread.leaderResolve'] }, entityId: shared.id } })).toBe(2);

    const admin = await mobileSessionFor(t, w.admin.staffId, { mfa: true });
    expect((await schoolReq(t, admin, 'GET', '/leader/escalations')).statusCode).toBe(403);
    expect((await schoolReq(t, homeroom, 'GET', '/leader/escalations')).json()).toMatchObject({ code: 'MOBILE_LEADER_ONLY' });
    expect((await schoolReq(t, w.director, 'GET', '/leader/escalations')).statusCode).toBe(200);
  });
  it('parallel ikki bildirish — bitta audit va bitta push; faol direktor yo\'q maktabda ham bildiriladi (push yo\'q)', async () => {
    const thread = await start(w.homeroom.staffId);
    const results = await Promise.all([1, 2].map(() => schoolReq(t, homeroom, 'POST', `/parent-threads/${thread.id}/escalate`)));
    expect(results.map((r) => r.statusCode)).toEqual([200, 200]);
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'parentThread.escalate', entityId: thread.id } })).toBe(1);
    expect(await t.prisma.schoolStaffPushQueue.count({ where: { kind: 'THREAD_ESCALATED' } })).toBe(1);

    await t.prisma.schoolStaff.update({ where: { id: w.director.staffId }, data: { active: false } });
    await t.prisma.schoolParentThread.update({ where: { id: thread.id }, data: { escalatedAt: null } });
    await t.prisma.schoolStaffPushQueue.deleteMany();
    expect((await schoolReq(t, homeroom, 'POST', `/parent-threads/${thread.id}/escalate`)).statusCode).toBe(200);
    expect(await t.prisma.schoolStaffPushQueue.count()).toBe(0);
  });

  it("direktor javobi adresatning o'qish holatini buzmaydi, ota-onaning o'qilmaganlari oshadi; boshqa muallifning clientMessageId'si — 409; boshqa maktab direktori — 404", async () => {
    const thread = await start(w.homeroom.staffId);
    await schoolReq(t, homeroom, 'POST', `/parent-threads/${thread.id}/read`);
    await schoolReq(t, homeroom, 'POST', `/parent-threads/${thread.id}/messages`, { body: 'Qabul qildim', clientMessageId: 'shared-id-01' });
    await schoolReq(t, homeroom, 'POST', `/parent-threads/${thread.id}/escalate`);
    const before = await t.prisma.schoolParentThread.findUniqueOrThrow({ where: { id: thread.id } });

    const collide = await schoolReq(t, director, 'POST', `/leader/escalations/${thread.id}/messages`, { body: 'Direktor', clientMessageId: 'shared-id-01' });
    expect(collide.statusCode).toBe(409);
    expect((await schoolReq(t, director, 'POST', `/leader/escalations/${thread.id}/messages`, { body: 'Direktor' })).statusCode).toBe(201);
    const after = await t.prisma.schoolParentThread.findUniqueOrThrow({ where: { id: thread.id } });
    expect(after.staffReadAt).toEqual(before.staffReadAt);
    expect(after.staffUnread).toBe(before.staffUnread + 1);
    expect(after.parentUnread).toBe(before.parentUnread + 1);

    const foreign = await seedWorld(t, 'begona-maktab');
    const foreignDirector = await mobileSessionFor(t, foreign.director.staffId, { mfa: true });
    expect((await schoolReq(t, foreignDirector, 'GET', `/leader/escalations/${thread.id}`)).statusCode).toBe(404);
    expect((await schoolReq(t, foreignDirector, 'POST', `/leader/escalations/${thread.id}/resolve`)).statusCode).toBe(404);
    expect((await schoolReq(t, foreignDirector, 'GET', '/leader/escalations')).json().items).toEqual([]);
  });
});
