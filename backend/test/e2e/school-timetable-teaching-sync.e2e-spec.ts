// Dars jadvalidan dars yuklamasi: katakda o'qituvchi aniq tanlanadi (`teacherStaffId`) — dars unga bog'lanadi va
// `teaching.manage` egasi saqlaganda sinf yuklamasi jadvalga moslanadi (qo'shiladi / almashgani tugatiladi). Sinf rahbari
// faqat sinfda allaqachon dars beradigan o'qituvchini tanlaydi, yuklamaga tegmaydi.

import { SchoolStaffRole, SchoolSubjectKey } from '@prisma/client';
import { resetDb } from './db';
import { createSchool } from './school-fixtures';
import { seedWorld, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

const lesson = (weekday: number, periodNo: number, subject: string, teacherStaffId?: string | null) => ({
  weekday,
  periodNo,
  subject,
  ...(teacherStaffId !== undefined && { teacherStaffId }),
});

interface LessonView {
  weekday: number;
  periodNo: number;
  subject: string;
  teacher: { staffId: string; fullName: string; source: 'PINNED' | 'AUTO' } | null;
  teacherPinned: boolean;
}

interface TeachingRow {
  staffId: string;
  classId: string;
  subject: SchoolSubjectKey | null;
  subjectName: string | null;
  active: boolean;
}

describe('School timetable — teaching load from the timetable', () => {
  let t: TestApp;
  let w: World;
  let seq = 0;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
  });

  afterAll(() => t.close());

  const put = (session: World['admin'], lessons: object[], classId = w.classB) =>
    schoolReq(t, session, 'PUT', `/timetable/classes/${classId}`, { lessons });
  const activeLoad = async (classId = w.classB) =>
    ((await schoolReq(t, w.director, 'GET', `/teaching-assignments?classId=${classId}`)).json() as TeachingRow[]).filter((r) => r.active);

  async function staff(fullName: string, role: SchoolStaffRole = 'TEACHER', schoolId = w.schoolId, active = true) {
    seq += 1;
    const row = await t.prisma.schoolStaff.create({ data: { schoolId, fullName, role, active, username: `sync-${seq}`, passwordHash: 'x' } });
    return row.id;
  }

  const assign = (staffId: string, classId: string, subject: SchoolSubjectKey) =>
    t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId, classId, subject, startsOn: '2000-01-01' } });

  it('director picks a teacher: the lessons are pinned and the assignment is created once, audited', async () => {
    const karimova = await staff('Karimova Dilnoza');
    const body = [lesson(1, 1, 'math', karimova), lesson(1, 2, 'math', karimova)];

    const res = await put(w.director, body);

    expect(res.statusCode).toBe(200);
    expect(res.json().teachingSync).toEqual({ created: 1, ended: 0 });
    const lessons = res.json().lessons as LessonView[];
    expect(lessons.map((l) => [l.teacherPinned, l.teacher])).toEqual([
      [true, { staffId: karimova, fullName: 'Karimova Dilnoza', source: 'PINNED' }],
      [true, { staffId: karimova, fullName: 'Karimova Dilnoza', source: 'PINNED' }],
    ]);
    expect(await activeLoad()).toEqual(expect.arrayContaining([expect.objectContaining({ staffId: karimova, subject: 'MATH', subjectName: null })]));
    const audit = await t.prisma.schoolAuditLog.findMany({ where: { action: 'teaching.assign' } });
    expect(audit).toHaveLength(1);
    expect(audit[0].summary).toContain('Karimova Dilnoza — 8-B');
    expect(audit[0].summary).toContain('(dars jadvalidan)');
    // Yuklamadagi sinf fan o'qituvchisining xodim formasida ham ko'rinadi (ko'zgu).
    expect(await t.prisma.schoolStaffClass.count({ where: { staffId: karimova, classId: w.classB } })).toBe(1);

    // Qayta saqlash — o'zgarish yo'q.
    expect((await put(w.admin, body)).json().teachingSync).toEqual({ created: 0, ended: 0 });
    expect(await t.prisma.schoolTeachingAssignment.count({ where: { staffId: karimova } })).toBe(1);
  });

  it('an existing assignment that covers the subject is reused (ALGEBRA covers math)', async () => {
    const karimova = await staff('Karimova Dilnoza');
    await assign(karimova, w.classB, 'ALGEBRA');

    const res = await put(w.director, [lesson(1, 1, 'math', karimova)]);

    expect(res.json().teachingSync).toEqual({ created: 0, ended: 0 });
    expect(await t.prisma.schoolTeachingAssignment.count({ where: { staffId: karimova } })).toBe(1);
  });

  it('a replaced teacher loses the subject only when every lesson of it names someone else', async () => {
    const karimova = await staff('Karimova Dilnoza');
    const nazarova = await staff('Nazarova Saida');
    await assign(karimova, w.classB, 'MATH');

    // Bitta dars hali tanlanmagan — jadval fanni to'liq belgilamagan: eski yuklama qoladi.
    const partial = await put(w.director, [lesson(1, 1, 'math', nazarova), lesson(1, 2, 'math', null)]);
    expect(partial.json().teachingSync).toEqual({ created: 1, ended: 0 });

    const full = await put(w.director, [lesson(1, 1, 'math', nazarova), lesson(1, 2, 'math', nazarova)]);
    expect(full.json().teachingSync).toEqual({ created: 0, ended: 1 });

    const load = await activeLoad();
    expect(load.filter((r) => r.subject === 'MATH').map((r) => r.staffId)).toEqual([nazarova]);
    // Seed yuklamasi (fan belgilanmagan) jadvalga tegishli emas — qoladi.
    expect(load.some((r) => r.staffId === w.teacher.staffId && r.subject === null)).toBe(true);
    const ended = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { action: 'teaching.end' } });
    expect(ended.summary).toContain('Karimova Dilnoza');
    expect(ended.summary).toContain('(dars jadvalidan)');
  });

  it('null unpins (auto again); a body without teacherStaffId keeps the old pin', async () => {
    const karimova = await staff('Karimova Dilnoza');
    await put(w.director, [lesson(1, 1, 'physics', karimova)]);

    const legacy = (await put(w.director, [lesson(1, 1, 'physics')])).json();
    expect(legacy.lessons[0]).toMatchObject({ teacherPinned: true, teacher: { staffId: karimova, source: 'PINNED' } });
    expect(legacy.teachingSync).toEqual({ created: 0, ended: 0 });

    const unpinned = (await put(w.director, [lesson(1, 1, 'physics', null)])).json();
    // Yuklama qoladi — avtomatik tanlov uni topadi.
    expect(unpinned.lessons[0]).toMatchObject({ teacherPinned: false, teacher: { staffId: karimova, source: 'AUTO' } });
  });

  it('a subject outside the catalogue becomes a school subject and an OTHER assignment', async () => {
    const karimova = await staff('Karimova Dilnoza');

    const res = await put(w.director, [lesson(1, 1, 'Robototexnika', karimova), lesson(1, 2, 'Fizika', karimova)]);

    expect(res.statusCode).toBe(200);
    expect(res.json().teachingSync).toEqual({ created: 2, ended: 0 });
    const custom = await t.prisma.schoolCustomSubject.findFirstOrThrow({ where: { schoolId: w.schoolId } });
    expect(custom).toMatchObject({ name: 'Robototexnika', nameKey: 'robototexnika' });
    const load = await activeLoad();
    expect(load).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ staffId: karimova, subject: 'OTHER', subjectName: 'Robototexnika' }),
        expect.objectContaining({ staffId: karimova, subject: 'PHYSICS' }),
      ]),
    );
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'subject.create' } })).toBe(1);
  });

  it('homeroom: only a teacher already teaching in the class, and the load is never touched', async () => {
    const stranger = await staff('Begona Ustoz');
    const physics = await staff('Fizik Ustoz');
    await assign(physics, w.classA, 'PHYSICS');
    const before = await t.prisma.schoolTeachingAssignment.count();

    const refused = await put(w.homeroom, [lesson(1, 1, 'math', stranger)], w.classA);
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject({ code: 'VALIDATION', message: 'lessons.0.teacherStaffId: errors.form.invalidTeacher' });

    const ok = await put(w.homeroom, [lesson(1, 1, 'math', physics)], w.classA);
    expect(ok.statusCode).toBe(200);
    expect(ok.json().teachingSync).toEqual({ created: 0, ended: 0 });
    expect(ok.json().lessons[0]).toMatchObject({ teacherPinned: true, teacher: { staffId: physics, source: 'PINNED' } });
    expect(await t.prisma.schoolTeachingAssignment.count()).toBe(before);
  });

  it('unknown, other-school, inactive and non-teaching staff are refused per cell; nothing is written', async () => {
    const { school } = await createSchool(t.prisma, 'other-school');
    const foreign = await staff('Boshqa Maktab', 'TEACHER', school.id);
    const inactive = await staff('Ketgan Ustoz', 'TEACHER', w.schoolId, false);
    const ok = await staff('Karimova Dilnoza');

    const res = await put(w.director, [
      lesson(1, 1, 'math', ok),
      lesson(1, 2, 'math', 'no-such-staff'),
      lesson(1, 3, 'math', foreign),
      lesson(1, 4, 'math', inactive),
      lesson(1, 5, 'math', w.duty.staffId),
    ]);

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      code: 'VALIDATION',
      message: [2, 3, 4, 5].map((i) => `lessons.${i - 1}.teacherStaffId: errors.form.invalidTeacher`).join('; '),
    });
    expect(await t.prisma.schoolTimetableLesson.count({ where: { classId: w.classB } })).toBe(0);
    expect(await t.prisma.schoolTeachingAssignment.count({ where: { staffId: ok } })).toBe(0);
  });
});
