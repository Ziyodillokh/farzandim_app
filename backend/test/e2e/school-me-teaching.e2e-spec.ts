// «Mening sinflarim va fanlarim» (TZ U20): o'qituvchi ilovasidagi uy ishi formasi uchun — faqat faol dars yuklamasi va
// rahbarlik sinflari, maktabning «boshlang'ich sinflarda uy ishi» bayrog'i bilan. Telefonda ham (MOBILE, `self`).

import { SchoolTokensService } from '../../src/school/auth/school-tokens.service';
import { resetDb } from './db';
import { at, DAY, seedWorld, Session, setNow, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

interface Teaching {
  primaryHomework: boolean;
  items: { classId: string; className: string; grade: number; subjects: string[]; homeroom: boolean; anySubject: boolean }[];
}

describe('School me/teaching', () => {
  let t: TestApp;
  let w: World;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    setNow(t, at(DAY, '08:50'));
  });

  afterAll(() => t.close());

  const teaching = async (s: Session) => {
    const res = await schoolReq(t, s, 'GET', '/me/teaching');
    expect(res.statusCode).toBe(200);
    return res.json() as Teaching;
  };

  const schoolIdOf = async (classId: string) => (await t.prisma.schoolClass.findUniqueOrThrow({ where: { id: classId } })).schoolId;

  async function mobileSession(staffId: string): Promise<Session> {
    const staff = await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staffId } });
    const session = await t.prisma.schoolStaffSession.create({
      data: { schoolId: staff.schoolId, staffId, channel: 'MOBILE', tokenHash: `teach-${staffId}`, expiresAt: new Date(Date.now() + 3_600_000) },
    });
    const token = t.app.get(SchoolTokensService).signAccess({ sub: staffId, sch: staff.schoolId, sid: session.id, tv: staff.tokenVersion });
    return { token, staffId };
  }

  it('lists only my active teaching load with subjects, on the phone too; ended and future rows are left out', async () => {
    const schoolId = await schoolIdOf(w.classA);
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { subject: 'MATH' } });
    await t.prisma.schoolTeachingAssignment.createMany({
      data: [
        { schoolId, staffId: w.teacher.staffId, classId: w.classB, subject: 'PHYSICS', startsOn: '2000-01-01' },
        { schoolId, staffId: w.teacher.staffId, classId: w.classA, subject: 'ENGLISH', startsOn: '2000-01-01', endsOn: '2001-01-01' },
        { schoolId, staffId: w.teacher.staffId, classId: w.classA, subject: 'HISTORY', startsOn: '2999-01-01' },
      ],
    });

    const result = await teaching(await mobileSession(w.teacher.staffId));

    expect(result).toEqual({
      primaryHomework: false,
      items: [{ classId: w.classB, className: '8-B', grade: 8, subjects: ['MATH', 'PHYSICS'], homeroom: false, anySubject: false }],
    });
  });

  it("a homeroom teacher gets the own class with any subject; the school's primary-homework switch is reported", async () => {
    await t.prisma.school.update({ where: { id: await schoolIdOf(w.classA) }, data: { primaryHomework: true } });

    const result = await teaching(w.homeroom);

    expect(result.primaryHomework).toBe(true);
    expect(result.items).toEqual([{ classId: w.classA, className: '7-A', grade: 7, subjects: [], homeroom: true, anySubject: true }]);
  });

  it('a row without a subject or a PRIMARY row allows any subject, like the server check', async () => {
    const schoolId = await schoolIdOf(w.classA);
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { subject: null } });
    await t.prisma.schoolTeachingAssignment.create({
      data: { schoolId, staffId: w.teacher.staffId, classId: w.classA, subject: 'PRIMARY', startsOn: '2000-01-01' },
    });

    const result = await teaching(await mobileSession(w.teacher.staffId));

    expect(result.items).toEqual([
      { classId: w.classA, className: '7-A', grade: 7, subjects: ['PRIMARY'], homeroom: false, anySubject: true },
      { classId: w.classB, className: '8-B', grade: 8, subjects: [], homeroom: false, anySubject: true },
    ]);
  });

  it('staff without classes get an empty list', async () => {
    expect((await teaching(w.admin)).items).toEqual([]);
  });
});
