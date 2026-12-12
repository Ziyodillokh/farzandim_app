// Dars jadvalidagi darsning o'qituvchisi (TZ P16): faol dars yuklamasidan avtomatik aniqlash, `teaching.manage` egasi
// qo'lda bog'lashi (pin), haftalik saqlashda bog'lanish saqlanishi, yuklama tugasa bog'lanish e'tiborsizligi.

import { SchoolSubjectKey } from '@prisma/client';
import { resetDb } from './db';
import { createSchool } from './school-fixtures';
import { seedWorld, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

const lesson = (weekday: number, periodNo: number, subject: string, extra: Record<string, unknown> = {}) => ({ weekday, periodNo, subject, ...extra });

interface LessonView {
  id: string;
  weekday: number;
  periodNo: number;
  subject: string;
  teacher: { staffId: string; fullName: string; source: 'PINNED' | 'AUTO' } | null;
  teacherPinned: boolean;
}

describe('School timetable — lesson teacher', () => {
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

  const get = (classId = w.classB) => schoolReq(t, w.admin, 'GET', `/timetable/classes/${classId}`);
  const put = (lessons: object[], classId = w.classB) => schoolReq(t, w.admin, 'PUT', `/timetable/classes/${classId}`, { lessons });
  const pin = (session: World['admin'], lessonId: string, body: object) =>
    schoolReq(t, session, 'PATCH', `/timetable/lessons/${lessonId}/teacher`, body);
  const lessonsOf = async (classId = w.classB) => (await get(classId)).json().lessons as LessonView[];

  /** `w.teacher` 8-B da fan o'qituvchisi (seed: fan belgilanmagan) — ismi va fani beriladi. */
  async function nameTeacher(fullName: string, subject: SchoolSubjectKey | null) {
    await t.prisma.schoolStaff.update({ where: { id: w.teacher.staffId }, data: { fullName } });
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { subject } });
  }

  async function seedForeignLesson() {
    const { school } = await createSchool(t.prisma, 'other-school');
    const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId: school.id } });
    const cls = await t.prisma.schoolClass.create({ data: { schoolId: school.id, grade: 5, letter: 'A', name: '5-A', shiftId: shift.id } });
    const row = await t.prisma.schoolTimetableLesson.create({ data: { schoolId: school.id, classId: cls.id, weekday: 1, periodNo: 1, subject: 'math' } });
    return row.id;
  }

  async function addTeacher(fullName: string, subject: SchoolSubjectKey | null, classId = w.classB, endsOn: string | null = null) {
    const staff = await t.prisma.schoolStaff.create({
      data: { schoolId: w.schoolId, fullName, role: 'TEACHER', username: `t-${fullName.split(' ')[0].toLowerCase()}`, passwordHash: 'x' },
    });
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: staff.id, classId, subject, startsOn: '2000-01-01', endsOn } });
    return staff.id;
  }

  it('auto: the only teacher with a matching subject; free-text subject with no match — nobody', async () => {
    await nameTeacher('Tosheva Malika', 'MATH');
    const saved = (await put([lesson(1, 1, 'math'), lesson(1, 2, 'Robototexnika')])).json().lessons as LessonView[];

    expect(saved[0].teacher).toEqual({ staffId: w.teacher.staffId, fullName: 'Tosheva Malika', source: 'AUTO' });
    expect(saved[0].teacherPinned).toBe(false);
    expect(saved[1].teacher).toBeNull();
    // Avtomatik tanlov bazaga yozilmaydi.
    expect(await t.prisma.schoolTimetableLesson.count({ where: { teacherStaffId: { not: null } } })).toBe(0);
  });

  it('auto: the timetable name, then the exact subject key; a teacher change follows the assignment', async () => {
    await nameTeacher('Tosheva Malika', 'MATH');
    const karimova = await addTeacher('Karimova Dilnoza', 'ALGEBRA');
    await put([lesson(1, 1, 'math'), lesson(1, 2, 'math', { teacherName: 'Karimova D.' }), lesson(1, 3, 'algebra')]);

    const [plain, named, algebra] = await lessonsOf();
    expect(plain.teacher?.staffId).toBe(w.teacher.staffId); // aniq kalit MATH
    expect(named.teacher?.staffId).toBe(karimova); // jadvaldagi ism
    expect(algebra.teacher?.staffId).toBe(karimova); // aniq kalit ALGEBRA

    // Toshevaning yuklamasi tugadi — birinchi dars ham Karimovaga o'tadi (jadval qayta saqlanmasdan).
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { endsOn: '2001-01-01' } });
    expect((await lessonsOf()).map((l) => l.teacher?.staffId)).toEqual([karimova, karimova, karimova]);
  });

  it('the class teachers for the picker: one row per teacher with all subjects, by name; ended and inactive left out', async () => {
    await nameTeacher('Tosheva Malika', 'MATH');
    await t.prisma.schoolTeachingAssignment.create({
      data: { schoolId: w.schoolId, staffId: w.teacher.staffId, classId: w.classB, subject: 'ALGEBRA', startsOn: '2000-01-01' },
    });
    const karimova = await addTeacher('Karimova Dilnoza', 'ENGLISH');
    await addTeacher('Aliyev Bobur', 'PHYSICS', w.classB, '2001-01-01');
    await addTeacher('Usmonov Jasur', 'HISTORY', w.classA);

    const body = (await get()).json() as { teachers: { staffId: string; fullName: string; subjects: string[]; customSubjects: string[] }[] };
    expect(body.teachers).toEqual([
      { staffId: karimova, fullName: 'Karimova Dilnoza', subjects: ['ENGLISH'], customSubjects: [] },
      { staffId: w.teacher.staffId, fullName: 'Tosheva Malika', subjects: ['ALGEBRA', 'MATH'], customSubjects: [] },
    ]);
  });

  it('inactive or anonymized staff are never matched', async () => {
    await nameTeacher('Tosheva Malika', 'MATH');
    await put([lesson(1, 1, 'math')]);
    await t.prisma.schoolStaff.update({ where: { id: w.teacher.staffId }, data: { active: false } });

    expect((await lessonsOf())[0].teacher).toBeNull();
  });

  it('pin: teaching.manage pins, pins "nobody" and returns to auto; audited', async () => {
    await nameTeacher('Tosheva Malika', 'MATH');
    const karimova = await addTeacher('Karimova Dilnoza', 'ALGEBRA');
    const [math] = (await put([lesson(1, 1, 'math')])).json().lessons as LessonView[];

    const pinned = await pin(w.admin, math.id, { mode: 'PINNED', staffId: karimova });
    expect(pinned.statusCode).toBe(200);
    expect(pinned.json()).toMatchObject({ teacher: { staffId: karimova, fullName: 'Karimova Dilnoza', source: 'PINNED' }, teacherPinned: true });

    const nobody = (await pin(w.director, math.id, { mode: 'PINNED', staffId: null })).json() as LessonView;
    expect(nobody).toMatchObject({ teacher: null, teacherPinned: true });
    expect((await lessonsOf())[0].teacher).toBeNull();

    const auto = (await pin(w.admin, math.id, { mode: 'AUTO' })).json() as LessonView;
    expect(auto).toMatchObject({ teacherPinned: false, teacher: { staffId: w.teacher.staffId, source: 'AUTO' } });

    const audit = await t.prisma.schoolAuditLog.findMany({ where: { action: 'timetable.teacher' }, orderBy: { at: 'asc' } });
    expect(audit).toHaveLength(3);
    expect(audit[0].summary).toContain('Karimova Dilnoza');
  });

  it('pin: only to a teacher with an active assignment in the class; other roles, other schools and bad bodies are refused', async () => {
    await nameTeacher('Tosheva Malika', 'MATH');
    const other = await addTeacher('Raximov Jasur', 'MATH', w.classA);
    const [math] = (await put([lesson(1, 1, 'math')])).json().lessons as LessonView[];

    expect((await pin(w.admin, math.id, { mode: 'PINNED', staffId: other })).statusCode).toBe(409);
    expect((await pin(w.admin, math.id, { mode: 'PINNED', staffId: w.homeroom.staffId })).statusCode).toBe(409);
    expect((await pin(w.teacher, math.id, { mode: 'AUTO' })).statusCode).toBe(403);
    expect((await pin(w.homeroom, math.id, { mode: 'AUTO' })).statusCode).toBe(403);
    expect((await pin(w.admin, 'no-such-lesson', { mode: 'AUTO' })).statusCode).toBe(404);
    // Boshqa maktabning darsi — 404 (bor-yo'qligi ham bilinmaydi).
    const foreign = await seedForeignLesson();
    expect((await pin(w.admin, foreign, { mode: 'AUTO' })).statusCode).toBe(404);
    expect(await t.prisma.schoolTimetableLesson.count({ where: { id: foreign, teacherPinned: false } })).toBe(1);
    expect((await pin(w.admin, math.id, { mode: 'SOMETIMES' })).statusCode).toBe(400);
    expect((await pin(w.admin, math.id, { mode: 'PINNED' })).statusCode).toBe(400);
    expect(await t.prisma.schoolTimetableLesson.count({ where: { teacherPinned: true } })).toBe(0);
  });

  it('weekly save keeps a pin on the same slot and subject, drops it when the subject changes', async () => {
    await nameTeacher('Tosheva Malika', 'MATH');
    const karimova = await addTeacher('Karimova Dilnoza', 'ALGEBRA');
    const saved = (await put([lesson(1, 1, 'math'), lesson(1, 2, 'math')])).json().lessons as LessonView[];
    await pin(w.admin, saved[0].id, { mode: 'PINNED', staffId: karimova });
    await pin(w.admin, saved[1].id, { mode: 'PINNED', staffId: karimova });

    // Panel jadvalni o'qituvchisiz yuboradi: 1-dars o'sha fan — saqlanadi; 2-dars fani o'zgardi — tushib qoladi.
    const again = (await put([lesson(1, 1, 'MATH', { room: '12' }), lesson(1, 2, 'english'), lesson(2, 1, 'math')])).json()
      .lessons as LessonView[];

    expect(again.map((l) => [l.weekday, l.periodNo, l.teacherPinned, l.teacher?.staffId ?? null])).toEqual([
      [1, 1, true, karimova],
      [1, 2, false, null],
      [2, 1, false, w.teacher.staffId],
    ]);
  });

  it('a pinned teacher whose assignment ended is ignored (auto takes over)', async () => {
    await nameTeacher('Tosheva Malika', 'MATH');
    const karimova = await addTeacher('Karimova Dilnoza', 'PHYSICS');
    const [math] = (await put([lesson(1, 1, 'math')])).json().lessons as LessonView[];
    await pin(w.admin, math.id, { mode: 'PINNED', staffId: karimova });

    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: karimova }, data: { endsOn: '2001-01-01' } });

    // Bog'lanish amalda emas (yuklama tugagan): ko'rinishda `teacherPinned: false`, o'qituvchi avtomatik.
    expect((await lessonsOf())[0]).toMatchObject({ teacherPinned: false, teacher: { staffId: w.teacher.staffId, source: 'AUTO' } });
  });
});
