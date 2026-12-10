// O'qituvchining «Bugun» ekrani (TZ U10) va «Administratsiyaga xabar» (U11): o'z darslari va holati, qo'ng'iroq
// bosqichi, dam olish kuni, ruxsatga bog'liq navbat, ma'lumot xatolari; xabar direktor lentasiga, kuniga bitta.

import { SchoolTokensService } from '../../src/school/auth/school-tokens.service';
import { resetDb } from './db';
import { at, DAY, seedWorld, Session, setNow, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

interface Today {
  date: string;
  weekday: number;
  dayOff: { reason: 'WEEKEND' | 'HOLIDAY'; name?: string } | null;
  bell: { kind: string; periodNo?: number } | null;
  lessons: {
    lessonId: string;
    classId: string;
    className: string;
    subject: string;
    periodNo: number;
    start: string;
    end: string;
    state: string;
    substitute?: true;
  }[];
  queue: { unreadThreads: number | null; toReview: number | null; earlyExitsToDecide: number | null };
  dataIssues: { kind: string; classId: string; className: string; subject: string | null }[];
}

const lesson = (weekday: number, periodNo: number, subject: string) => ({ weekday, periodNo, subject });

describe('School me/today', () => {
  let t: TestApp;
  let w: World;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    // 8-B: matematika o'qituvchisi (w.teacher); seshanba — 1, 2, 4-darslar matematika, 3-dars ingliz tili (boshqaniki).
    await t.prisma.schoolStaff.update({ where: { id: w.teacher.staffId }, data: { fullName: 'Tosheva Malika' } });
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { subject: 'MATH' } });
    const put = await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classB}`, {
      lessons: [lesson(2, 4, 'math'), lesson(2, 1, 'math'), lesson(2, 2, 'math'), lesson(2, 3, 'english'), lesson(3, 1, 'math')],
    });
    expect(put.statusCode).toBe(200);
    setNow(t, at(DAY, '08:50'));
  });

  afterAll(() => t.close());

  const today = async (s: Session) => {
    const res = await schoolReq(t, s, 'GET', '/me/today');
    expect(res.statusCode).toBe(200);
    return res.json() as Today;
  };

  async function mobileSession(staffId: string): Promise<Session> {
    const staff = await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staffId } });
    const session = await t.prisma.schoolStaffSession.create({
      data: { schoolId: staff.schoolId, staffId, channel: 'MOBILE', tokenHash: `me-${staffId}`, expiresAt: new Date(Date.now() + 3_600_000) },
    });
    const token = t.app.get(SchoolTokensService).signAccess({ sub: staffId, sch: staff.schoolId, sid: session.id, tv: staff.tokenVersion });
    return { token, staffId };
  }

  it("my lessons for today with times and states; the bell phase; another teacher's lesson is not mine", async () => {
    const day = await today(w.teacher);

    expect(day).toMatchObject({ date: DAY, weekday: 2, dayOff: null, bell: { kind: 'BREAK', periodNo: 1 } });
    expect(day.lessons.map((l) => [l.periodNo, l.start, l.end, l.state, l.className, l.subject])).toEqual([
      [1, '08:00', '08:45', 'DONE', '8-B', 'math'],
      [2, '08:55', '09:40', 'NEXT', '8-B', 'math'],
      [4, '10:55', '11:40', 'LATER', '8-B', 'math'],
    ]);
  });

  it('works on the phone (MOBILE session) the same way', async () => {
    const day = await today(await mobileSession(w.teacher.staffId));
    expect(day.lessons).toHaveLength(3);
  });

  it('a homeroom teacher without assignments has no lessons but sees the bell of the class shift', async () => {
    const day = await today(w.homeroom);
    expect(day).toMatchObject({ lessons: [], dayOff: null, bell: { kind: 'BREAK' } });
  });

  it("substitutions: the substitute sees today's covered lesson (marked), the replaced teacher no longer does", async () => {
    // 7-A: seshanba 3-dars — tarix (jadvalda o'qituvchisi yo'q); bugun uni w.teacher o'tadi.
    // 8-B: 4-dars (w.teacher matematikasi) — bugun sinf rahbari o'tadi.
    expect((await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classA}`, { lessons: [lesson(2, 3, 'history')] })).statusCode).toBe(200);
    const cover = (classId: string, periodNo: number, staffId: string) =>
      schoolReq(t, w.admin, 'POST', '/timetable/substitutions', { classId, date: DAY, periodNo, staffId });
    expect((await cover(w.classA, 3, w.teacher.staffId)).statusCode).toBe(201);
    expect((await cover(w.classB, 4, w.homeroom.staffId)).statusCode).toBe(201);

    const summary = (day: Today) => day.lessons.map((l) => [l.periodNo, l.className, l.subject, l.state, l.substitute ?? false]);
    const mine = await today(w.teacher);
    expect(summary(mine)).toEqual([
      [1, '8-B', 'math', 'DONE', false],
      [2, '8-B', 'math', 'NEXT', false],
      [3, '7-A', 'history', 'LATER', true],
    ]);
    // Jadval bo'yicha 4-dars hamon meniki — ma'lumot xatosi chiqmaydi.
    expect(mine.dataIssues).toEqual([]);
    expect(summary(await today(w.homeroom))).toEqual([[4, '8-B', 'math', 'NEXT', true]]);
  });

  it('holiday and weekend: day off, no lessons', async () => {
    await t.prisma.schoolHoliday.create({ data: { schoolId: w.schoolId, date: DAY, name: 'Mustaqillik' } });
    expect(await today(w.teacher)).toMatchObject({ dayOff: { reason: 'HOLIDAY', name: 'Mustaqillik' }, lessons: [], bell: { kind: 'DAY_OFF' } });

    setNow(t, at('2026-10-25', '09:00')); // yakshanba
    expect(await today(w.teacher)).toMatchObject({ dayOff: { reason: 'WEEKEND' }, lessons: [], bell: { kind: 'DAY_OFF' } });
  });

  it('queue: unread parent threads, homework to review, early exits to decide — only with the matching permission', async () => {
    await t.prisma.schoolParentThread.create({
      data: { schoolId: w.schoolId, staffId: w.teacher.staffId, studentId: w.bek, guardianId: w.guardianId, staffUnread: 2 },
    });
    await t.prisma.schoolParentThread.create({
      data: { schoolId: w.schoolId, staffId: w.homeroom.staffId, studentId: w.vali, guardianId: w.guardianId, staffUnread: 0 },
    });
    const homework = await t.prisma.schoolLearningAssignment.create({
      data: { schoolId: w.schoolId, materialKind: 'WRITTEN', materialId: 'written', classIds: [w.classB], dueDate: DAY, byStaffId: w.teacher.staffId },
    });
    await t.prisma.schoolHomeworkSubmission.create({ data: { assignmentId: homework.id, studentId: w.bek } });
    await t.prisma.schoolEarlyExit.create({
      data: { schoolId: w.schoolId, studentId: w.vali, classId: w.classA, date: DAY, time: '12:00', reason: 'Shifokor', pickupBy: 'Onasi' },
    });

    expect((await today(w.teacher)).queue).toEqual({ unreadThreads: 1, toReview: 1, earlyExitsToDecide: null });
    expect((await today(w.homeroom)).queue).toMatchObject({ unreadThreads: 0, earlyExitsToDecide: 1 });
  });

  it('data issues: an assignment with no lesson of mine in the timetable', async () => {
    expect((await today(w.teacher)).dataIssues).toEqual([]);

    await t.prisma.schoolTeachingAssignment.create({
      data: { schoolId: w.schoolId, staffId: w.teacher.staffId, classId: w.classB, subject: 'PHYSICS', startsOn: '2000-01-01' },
    });
    expect((await today(w.teacher)).dataIssues).toEqual([{ kind: 'ASSIGNMENT_WITHOUT_LESSONS', classId: w.classB, className: '8-B', subject: 'PHYSICS' }]);
  });

  describe('data-issue', () => {
    const report = (s: Session, body: object) => schoolReq(t, s, 'POST', '/me/data-issue', body);
    const feedOf = async (s: Session) =>
      ((await schoolReq(t, s, 'GET', '/notifications/feed')).json() as { kind: string; params: Record<string, string>; subject: unknown; href: string | null }[]).filter(
        (i) => i.kind === 'TEACHER_DATA_ISSUE',
      );

    it("reaches the director's feed with name, class and note; one entry per teacher, kind, class and day", async () => {
      const first = await report(w.teacher, { kind: 'LESSON_MISSING', classId: w.classB, note: '5-dars jadvalda yo‘q' });
      expect(first.statusCode).toBe(200);
      expect(first.json()).toEqual({ sent: true });
      await report(w.teacher, { kind: 'LESSON_MISSING', classId: w.classB, note: 'Payshanba 5-dars' });

      const feed = await feedOf(w.director);
      expect(feed).toHaveLength(1);
      expect(feed[0]).toMatchObject({
        params: { name: 'Tosheva Malika', className: '8-B', issue: 'LESSON_MISSING', note: 'Payshanba 5-dars' },
        subject: { uz: 'Payshanba 5-dars', ru: 'Payshanba 5-dars' },
        href: '/timetable',
      });
      expect(await feedOf(w.admin)).toHaveLength(1);
      expect(await feedOf(w.homeroom)).toHaveLength(0);

      // Izohsiz qayta yuborish oldingi izohni o'chirmaydi.
      await report(w.teacher, { kind: 'LESSON_MISSING', classId: w.classB });
      expect((await feedOf(w.director))[0].params.note).toBe('Payshanba 5-dars');
    });

    it('from the phone too; another class, bad kind and OTHER without a note are refused', async () => {
      const phone = await mobileSession(w.teacher.staffId);
      expect((await report(phone, { kind: 'ASSIGNMENT_WITHOUT_LESSONS', classId: w.classB })).statusCode).toBe(200);

      expect((await report(w.teacher, { kind: 'LESSON_MISSING', classId: w.classA })).statusCode).toBe(403);
      expect((await report(w.teacher, { kind: 'SOMETHING' })).statusCode).toBe(400);
      expect((await report(w.teacher, { kind: 'LESSON_MISSING' })).statusCode).toBe(400);
      expect((await report(w.teacher, { kind: 'ASSIGNMENT_WITHOUT_LESSONS' })).statusCode).toBe(400);
      expect((await report(w.teacher, { kind: 'OTHER' })).statusCode).toBe(400);
      expect((await report(w.teacher, { kind: 'OTHER', note: 'x'.repeat(281) })).statusCode).toBe(400);
      expect(await t.prisma.schoolStaffNotification.count({ where: { kind: 'TEACHER_DATA_ISSUE' } })).toBe(1);
    });
  });
});
