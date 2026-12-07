// AT-U17 (TZ U17, U42, P19): ota-ona sokin vaqtda yozadi — o'qituvchiga push yo'q, ertalab bitta yig'ma; o'qituvchi sokin
// vaqtda o'qisa, ota-ona «ko'rildi»ni faqat sokin vaqt tugagach ko'radi. Javob yozilsa yoki ish vaqtida o'qilsa — darhol.

import { StaffPushDispatcher } from '../../src/school/staff-notify/staff-push-dispatcher.service';
import { resetDb } from './db';
import { createParent, TestParent } from './factories';
import { at, setNow } from './school-attendance-fixtures';
import { addFamily, createClass, Family, parentCall, schoolCall } from './school-comms-fixtures';
import { createSchool, createStaff, login, LoggedIn } from './school-fixtures';
import { createTestApp, TestApp } from './test-app';

const TUESDAY = '2026-10-20';
const WEDNESDAY = '2026-10-21';
const TOKEN = 'push-token-homeroom';

describe('School parent messages in quiet hours (AT-U17)', () => {
  let t: TestApp;
  let call: ReturnType<typeof schoolCall>;
  let parentApi: ReturnType<typeof parentCall>;
  let homeroomId: string;
  let classId: string;
  let homeroom: LoggedIn;
  let mother: TestParent;
  let fam: Family;

  beforeAll(async () => {
    t = await createTestApp();
    call = schoolCall(t.app);
    parentApi = parentCall(t.app);
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    const { school } = await createSchool(t.prisma);
    classId = (await createClass(t.prisma, school.id, 6, 'B')).id;
    homeroomId = (await createStaff(t.prisma, school.id, 'HOMEROOM', 'rahbar', [classId])).id;
    await t.prisma.schoolClass.update({ where: { id: classId }, data: { homeroomStaffId: homeroomId } });
    await t.prisma.schoolStaffSession.create({
      data: { schoolId: school.id, staffId: homeroomId, channel: 'MOBILE', tokenHash: 'quiet-phone', pushToken: TOKEN, expiresAt: new Date(Date.now() + 3_600_000) },
    });
    homeroom = await login(t.app, 'rahbar');
    mother = await createParent(t.prisma);
    fam = await addFamily(t.prisma, school.id, classId, { userId: mother.userId, lastName: 'Karimova' });
  });

  afterAll(() => t.close());

  const write = async () => {
    const res = await parentApi(mother.token, 'POST', '/threads', { staffId: homeroomId, studentId: fam.studentId, topic: 'ABSENCE', body: 'Ertaga kelmaydi' });
    expect(res.statusCode).toBeLessThan(300);
    return res.json().id as string;
  };
  const parentSeen = async (threadId: string) =>
    ((await parentApi(mother.token, 'GET', `/threads/${threadId}`)).json() as { messages: { author: string; seen: boolean }[] }).messages.find((m) => m.author === 'PARENT')?.seen;
  const dispatch = (day: string, hhmm: string) => t.app.get(StaffPushDispatcher).dispatchDue(at(day, hhmm));
  const pushes = () => t.fcm.sent.filter((s) => s.tokens?.includes(TOKEN)).map((s) => s.payload);

  it('Tuesday 21:40 message, read at 21:45: no push at night, one digest at 07:30, «seen» only from 07:30', async () => {
    setNow(t, at(TUESDAY, '21:40'));
    const threadId = await write();
    expect(await t.prisma.schoolStaffPushQueue.findMany({ select: { staffId: true, kind: true, urgency: true, classId: true, data: true } })).toEqual([
      { staffId: homeroomId, kind: 'PARENT_MESSAGE', urgency: 'NEXT_BREAK', classId, data: { threadId } },
    ]);
    await dispatch(TUESDAY, '21:41');
    expect(pushes()).toEqual([]);

    setNow(t, at(TUESDAY, '21:45'));
    expect((await call(homeroom, 'POST', `/parent-threads/${threadId}/read`)).statusCode).toBeLessThan(300);
    expect(await parentSeen(threadId)).toBe(false);

    setNow(t, at(WEDNESDAY, '07:29'));
    expect(await parentSeen(threadId)).toBe(false);
    setNow(t, at(WEDNESDAY, '07:31'));
    expect(await parentSeen(threadId)).toBe(true);

    await dispatch(WEDNESDAY, '07:31');
    expect(pushes()).toEqual([expect.objectContaining({ title: 'Ertalabki yig‘ma', body: 'Ota-onadan yangi xabar: 1' })]);
  });

  it('a reply in quiet hours or a read in working time shows «seen» right away', async () => {
    setNow(t, at(TUESDAY, '21:40'));
    const night = await write();
    setNow(t, at(TUESDAY, '22:00'));
    expect((await call(homeroom, 'POST', `/parent-threads/${night}/messages`, { body: 'Xo‘p, rahmat' })).statusCode).toBeLessThan(300);
    expect(await parentSeen(night)).toBe(true);

    setNow(t, at(WEDNESDAY, '14:00'));
    await parentApi(mother.token, 'POST', `/threads/${night}/messages`, { body: 'Yana bir savol' });
    setNow(t, at(WEDNESDAY, '14:05'));
    await call(homeroom, 'POST', `/parent-threads/${night}/read`);
    expect(await parentSeen(night)).toBe(true);
  });
});
