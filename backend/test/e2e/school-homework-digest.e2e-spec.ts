// TZ U24 (P20b): o'quvchilarning yangi ishlari muallifga kuniga bitta push — «chiqarish paytida» (oxirgi dars tugagach, darssiz
// kun — 15:00) shu paytgacha yig'ilganlar; keyin kelganlar ertangi chiqarish paytini kutadi (ertalabki yig'maga tushmaydi).

import { StaffPushDispatcher } from '../../src/school/staff-notify/staff-push-dispatcher.service';
import { resetDb } from './db';
import { TestChild } from './factories';
import { addStudent, at, DAY, seedWorld, setNow, World } from './school-attendance-fixtures';
import { createWritten, jpeg, linkNewChild, memoryStorage, MemoryStorage, schoolReq, submitHomework } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

const NEXT_DAY = '2026-10-21';
const TOKEN = 'push-token-author';
const lesson = (weekday: number, periodNo: number, subject: string) => ({ weekday, periodNo, subject });

describe('School homework digest push (U24)', () => {
  let t: TestApp;
  let storage: MemoryStorage;
  let w: World;
  let bek: TestChild;

  beforeAll(async () => {
    storage = memoryStorage();
    t = await createTestApp({ storage });
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    storage.objects.clear();
    t.fcm.reset();
    w = await seedWorld(t);
    // Muallif — 8-B matematika o'qituvchisi: seshanba 1, 2, 4-darslar (oxirgisi 10:55–11:40).
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { subject: 'MATH' } });
    await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classB}`, { lessons: [lesson(2, 1, 'math'), lesson(2, 2, 'math'), lesson(2, 4, 'math')] });
    await t.prisma.schoolStaffSession.create({
      data: { schoolId: w.schoolId, staffId: w.teacher.staffId, channel: 'MOBILE', tokenHash: 'digest-phone', pushToken: TOKEN, expiresAt: new Date(Date.now() + 3_600_000) },
    });
    setNow(t, at(DAY, '09:00'));
    bek = await linkNewChild(t, w.bek);
  });

  afterAll(() => t.close());

  const dispatch = (day: string, hhmm: string) => t.app.get(StaffPushDispatcher).dispatchDue(at(day, hhmm));
  const pushes = () => t.fcm.sent.filter((s) => s.tokens?.includes(TOKEN)).map((s) => s.payload);
  const submit = async (token: string, assignmentId: string, seed: string) => {
    const res = await submitHomework(t, token, assignmentId, [{ data: jpeg(seed) }]);
    expect(res.statusCode).toBeLessThan(300);
  };
  /** Navbat elementi test soatida paydo bo'lgandek (yaratilish vaqti — bazaning haqiqiy soati). */
  const appearedAt = (day: string, hhmm: string) =>
    t.prisma.schoolStaffPushQueue.updateMany({ where: { status: 'PENDING' }, data: { createdAt: at(day, hhmm) } });

  it('one push a day at the release moment (after the last lesson) with all new works; later ones wait for the next release', async () => {
    const a = await createWritten(t, w.teacher, [w.classB]);
    const olim = await linkNewChild(t, (await addStudent(t, w.schoolId, w.classB, 'Karimov', 'Olim')).id);
    await submit(bek.token, a.id, 'one');
    await submit(bek.token, a.id, 'two'); // tekshirilmagan ishni yangilash — yangi ish emas
    await submit(olim.token, a.id, 'three');
    expect(await t.prisma.schoolStaffPushQueue.findMany({ select: { kind: true, urgency: true, classId: true, count: true, status: true } })).toEqual([
      { kind: 'HOMEWORK_SUBMITTED', urgency: 'AFTER_LESSONS', classId: w.classB, count: 2, status: 'PENDING' },
    ]);
    await appearedAt(DAY, '09:00');

    await dispatch(DAY, '10:00'); // oxirgi dars hali oldinda
    await dispatch(DAY, '11:00'); // dars paytida
    expect(pushes()).toEqual([]);
    await dispatch(DAY, '11:41');
    expect(pushes()).toEqual([expect.objectContaining({ title: 'Tekshirish uchun uy ishi', body: '8-B · 2 ta', androidChannelId: 'ustoz_homework_submitted' })]);

    // Qaytarilgan ish qayta topshirildi — yangi ish; bugungi chiqarish payti o'tgan → ertangi chiqarish paytida (darssiz kun — 15:00).
    await t.prisma.schoolHomeworkSubmission.updateMany({ where: { studentId: { not: w.bek } }, data: { status: 'RETURNED' } });
    await submit(olim.token, a.id, 'four');
    await appearedAt(DAY, '12:00');
    await dispatch(DAY, '12:00');
    await dispatch(NEXT_DAY, '07:40'); // ertalabki yig'maga tushmaydi
    await dispatch(NEXT_DAY, '14:59');
    expect(pushes()).toHaveLength(1);
    await dispatch(NEXT_DAY, '15:01');
    expect(pushes()[1]).toMatchObject({ title: 'Tekshirish uchun uy ishi', body: '8-B' });
  });
});
