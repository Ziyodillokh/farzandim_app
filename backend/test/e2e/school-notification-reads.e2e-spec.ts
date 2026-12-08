// Bildirishnomalarning o'qilganlik holati serverda (TZ U44, P19): panel va ilova uchun umumiy — telefonda o'qilgan =
// webda o'qilgan. Kalit — id + vaqt (joyida yangilangan bildirishnoma yana o'qilmagan bo'ladi); «Hammasini o'qildi» —
// shu paytgacha bo'lganlarning hammasi; `?since` — faqat yangilari.

import { addDays, tashkentDay } from '../../src/common/time/tashkent';
import { SchoolTokensService } from '../../src/school/auth/school-tokens.service';
import { resetDb } from './db';
import { mobileSessionFor, seedWorld, Session, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

interface FeedItem {
  id: string;
  at: string;
  kind: string;
  read: boolean;
}

describe('School notification read state (U44)', () => {
  let t: TestApp;
  let w: World;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
  });

  afterAll(() => t.close());

  /** O'qituvchiga atalgan, uning sinfiga (8-B) bog'langan saqlangan bildirishnoma. */
  async function notice(id: string, at: string, staffIds = [w.teacher.staffId, w.homeroom.staffId]) {
    await t.prisma.schoolStaffNotification.create({
      data: {
        id,
        schoolId: w.schoolId,
        kind: 'TEACHER_DATA_ISSUE',
        at: new Date(at),
        roles: ['TEACHER', 'HOMEROOM'],
        classIds: [w.classB],
        staffIds,
        params: { name: 'X', className: '8-B', issue: 'OTHER', note: '' },
      },
    });
  }

  async function phone(staffId: string): Promise<Session> {
    const staff = await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staffId } });
    const session = await t.prisma.schoolStaffSession.create({
      data: { schoolId: staff.schoolId, staffId, channel: 'MOBILE', tokenHash: `reads-${staffId}`, expiresAt: new Date(Date.now() + 3_600_000) },
    });
    const token = t.app.get(SchoolTokensService).signAccess({ sub: staffId, sch: staff.schoolId, sid: session.id, tv: staff.tokenVersion });
    return { token, staffId };
  }

  const feed = async (s: Session, query = '') => {
    const res = await schoolReq(t, s, 'GET', `/notifications/feed${query}`);
    expect(res.statusCode).toBe(200);
    return (res.json() as FeedItem[]).filter((i) => i.kind === 'TEACHER_DATA_ISSUE');
  };
  const readOf = (items: FeedItem[]) => Object.fromEntries(items.map((i) => [i.id, i.read]));

  it('read on the web = read on the phone; an item updated in place is unread again', async () => {
    await notice('n1', '2026-10-20T08:00:00+05:00');
    await notice('n2', '2026-10-20T09:00:00+05:00');
    const mobile = await phone(w.teacher.staffId);
    expect(readOf(await feed(w.teacher))).toEqual({ n1: false, n2: false });

    const [n1] = (await feed(w.teacher)).filter((i) => i.id === 'n1');
    const marked = await schoolReq(t, w.teacher, 'POST', '/notifications/read', { items: [{ id: n1.id, at: n1.at }] });
    expect(marked.statusCode).toBe(200);
    expect(readOf(await feed(mobile))).toEqual({ n1: true, n2: false });

    await t.prisma.schoolStaffNotification.update({ where: { id: 'n1' }, data: { at: new Date('2026-10-20T10:00:00+05:00') } });
    expect(readOf(await feed(mobile))).toEqual({ n1: false, n2: false });
  });

  it('read-all from the phone: everything until now is read; a newer one is not; reads are per staff member', async () => {
    await notice('n1', '2026-10-20T08:00:00+05:00');
    const mobile = await phone(w.teacher.staffId);
    expect((await schoolReq(t, mobile, 'POST', '/notifications/read-all')).statusCode).toBe(200);
    expect(readOf(await feed(w.teacher))).toEqual({ n1: true });

    await notice('n2', new Date(Date.now() + 1000).toISOString());
    await t.prisma.schoolStaffNotification.update({ where: { id: 'n2' }, data: { at: new Date() } });
    const after = await feed(w.teacher);
    expect(readOf(after).n1).toBe(true);
    expect(readOf(after).n2).toBe(false);
    expect(await t.prisma.schoolNotificationRead.count({ where: { staffId: w.teacher.staffId, NOT: { key: '*' } } })).toBe(0);

    // Boshqa xodim uchun o'qilmagan.
    await t.prisma.schoolStaff.update({ where: { id: w.homeroom.staffId }, data: { role: 'TEACHER' } });
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: w.homeroom.staffId, classId: w.classB, startsOn: '2000-01-01' } });
    expect(readOf(await feed(w.homeroom)).n1).toBe(false);
  });

  it('?since returns only newer items; bad input is refused', async () => {
    await notice('n1', '2026-10-20T08:00:00+05:00');
    await notice('n2', '2026-10-20T09:00:00+05:00');
    expect((await feed(w.teacher, '?since=2026-10-20T08:30:00%2B05:00')).map((i) => i.id)).toEqual(['n2']);

    expect((await schoolReq(t, w.teacher, 'GET', '/notifications/feed?since=yesterday')).statusCode).toBe(400);
    expect((await schoolReq(t, w.teacher, 'GET', '/notifications/feed?since=2026-10-20T08:30')).statusCode).toBe(400);
    const tooMany = Array.from({ length: 101 }, (_, i) => ({ id: `x${i}`, at: '2026-10-20T08:00:00.000Z' }));
    expect((await schoolReq(t, w.teacher, 'POST', '/notifications/read', { items: tooMany })).statusCode).toBe(400);
    expect((await schoolReq(t, w.teacher, 'POST', '/notifications/read', { items: [{ id: 'n1', at: 'soon' }] })).statusCode).toBe(400);
  });

  it('the phone never shows school-wide notifications (no class): only ones bound to my classes (TZ U07)', async () => {
    const roleWide = (id: string, staffIds: string[]) =>
      t.prisma.schoolStaffNotification.create({
        data: { id, schoolId: w.schoolId, kind: 'STAFF_DELETION_REQUEST', at: new Date('2026-10-20T08:00:00+05:00'), roles: ['HOMEROOM'], classIds: [], staffIds, params: { name: 'X' } },
      });
    await roleWide('wide-role', []);
    await roleWide('wide-targeted', [w.homeroom.staffId]);
    const kindsOf = async (s: Session) =>
      ((await schoolReq(t, s, 'GET', '/notifications/feed')).json() as FeedItem[]).filter((i) => i.kind === 'STAFF_DELETION_REQUEST').map((i) => i.id).sort();

    expect(await kindsOf(w.homeroom)).toEqual(['wide-role', 'wide-targeted']);
    expect(await kindsOf(await phone(w.homeroom.staffId))).toEqual([]);
  });

  it("phone early-exit items match the phone list: only today, only classes I decide for; the family reason only where I may decide", async () => {
    // Sinf rahbari 8-B da ham dars beradi — u yerda erta ketishni hal qilmaydi, sababni ham ko'rmaydi.
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: w.homeroom.staffId, classId: w.classB, startsOn: '2000-01-01' } });
    const today = tashkentDay();
    const base = { schoolId: w.schoolId, time: '11:00', pickupBy: 'Onasi', status: 'PENDING' as const };
    const own = await t.prisma.schoolEarlyExit.create({
      data: { ...base, studentId: w.vali, classId: w.classA, date: today, reason: 'Tish shifokori', requestedAt: new Date(Date.now() - 60_000) },
    });
    const old = await t.prisma.schoolEarlyExit.create({
      data: { ...base, studentId: w.malika, classId: w.classA, date: addDays(today, -3), reason: 'Oilaviy sabab', requestedAt: new Date(Date.now() - 3 * 86_400_000) },
    });
    const taught = await t.prisma.schoolEarlyExit.create({
      data: { ...base, studentId: w.bek, classId: w.classB, date: today, reason: 'Kasalxona', requestedAt: new Date(Date.now() - 120_000) },
    });
    type Exit = { id: string; kind: string; subject: { uz: string } | null };
    const exits = async (s: Session) =>
      new Map(((await schoolReq(t, s, 'GET', '/notifications/feed')).json() as Exit[]).filter((n) => n.kind === 'EARLY_EXIT_PENDING').map((n) => [n.id, n.subject?.uz ?? null]));

    // Panel o'zgarmagan: tarix bilan, dars beradigan sinfi ham.
    expect([...(await exits(w.homeroom)).keys()].sort()).toEqual([`exit:${own.id}`, `exit:${old.id}`, `exit:${taught.id}`].sort());
    // Telefon — `GET /attendance/early-exits` bilan bir xil: faqat bugungi va faqat rahbarlik sinfi.
    expect(await exits(await mobileSessionFor(t, w.homeroom.staffId))).toEqual(new Map([[`exit:${own.id}`, 'Tish shifokori']]));
    expect(await exits(await mobileSessionFor(t, w.teacher.staffId))).toEqual(new Map());
    // Rahbar telefoni — butun maktab, bugungi; sabab faqat erta ketishni hal qila oladigan rahbarga (admin, direktor emas).
    expect(await exits(await mobileSessionFor(t, w.admin.staffId, { mfa: true }))).toEqual(
      new Map([[`exit:${own.id}`, 'Tish shifokori'], [`exit:${taught.id}`, 'Kasalxona']]),
    );
    expect(await exits(await mobileSessionFor(t, w.director.staffId, { mfa: true }))).toEqual(
      new Map([[`exit:${own.id}`, null], [`exit:${taught.id}`, null]]),
    );
  });
});
