// TZ U37–U40 (P29a, Q02): 1-dars yo'qlamasi. Oyna 1-dars boshida ochiladi (+20 da yopiladi); oluvchi — darsning
// o'qituvchisi, bo'lmasa sinf rahbari; ro'yxat eshik ma'lumotidan oldindan to'ldiriladi. ROLLCALL'da natija U39 jadvali
// bo'yicha yoziladi, SHADOW'da faqat qayd etiladi, AUTO'da yo'qlama yo'q.

import { AttendanceAbsenceCron } from '../../src/school/attendance/attendance-absence.cron';
import { AttendanceArrivalService } from '../../src/school/attendance/attendance-arrival.service';
import { resetDb } from './db';
import { addStudent, at, DAY, mobileSessionFor, seedWorld, Session, setNow, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createSchool, createStaff } from './school-fixtures';
import { createTestApp, TestApp } from './test-app';

type RollCallView = {
  id: string | null;
  classId: string;
  status: 'OPEN' | 'CONFIRMED';
  lessonStart: string;
  closesAt: string;
  doorData: boolean;
  students: Array<{ id: string; entered: boolean; recordStatus: string | null; outcome: string }>;
};

describe("1-dars yo'qlamasi (TZ U37–U40)", () => {
  let t: TestApp;
  let w: World;
  let teacher: Session;
  let homeroom: Session;
  let olim: string;
  let zarina: string;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    w = await seedWorld(t);
    olim = (await addStudent(t, w.schoolId, w.classA, 'Karimov', 'Olim')).id;
    zarina = (await addStudent(t, w.schoolId, w.classA, 'Yusupova', 'Zarina')).id;
    // 7-A da seshanba 1-dars (08:00–08:45) — matematika; uni dars yuklamasi bo'yicha alohida o'qituvchi o'tadi.
    const math = await createStaff(t.prisma, w.schoolId, 'TEACHER', 'matematik');
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: math.id, classId: w.classA, subject: 'MATH', startsOn: '2000-01-01' } });
    await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classA}`, { lessons: [{ weekday: 2, periodNo: 1, subject: 'math' }, { weekday: 2, periodNo: 2, subject: 'math' }] });
    teacher = await mobileSessionFor(t, math.id);
    homeroom = await mobileSessionFor(t, w.homeroom.staffId);
    setNow(t, at(DAY, '08:05'));
  });

  afterAll(() => t.close());

  const setMode = (absenceMode: string, rollCallWindowMinutes = 20) =>
    schoolReq(t, w.director, 'PUT', '/settings/attendance', { absenceMode, rollCallWindowMinutes });
  const current = async (s: Session) => {
    const res = await schoolReq(t, s, 'GET', '/attendance/roll-calls/current');
    expect(res.statusCode).toBe(200);
    return res.json() as { absenceMode: string; rollCallWindowMinutes: number; items: RollCallView[] };
  };
  const confirm = (s: Session, marks: Array<{ studentId: string; mark: string }> = []) =>
    schoolReq(t, s, 'POST', '/attendance/roll-calls', { classId: w.classA, marks });
  const record = (studentId: string) => t.prisma.schoolAttendance.findUnique({ where: { studentId_date: { studentId, date: DAY } } });
  async function cardArrival(studentId: string, hhmm: string) {
    await t.app.get(AttendanceArrivalService).arrive({
      schoolId: w.schoolId,
      studentId,
      classId: w.classA,
      shiftStart: '08:00',
      lateAfterMinutes: 10,
      source: 'CARD',
      byStaffId: w.director.staffId,
      now: at(DAY, hhmm),
    });
  }

  it("sozlama: faqat settings.manage, oyna 15–30, jurnalda; rejim o'zgargan payt saqlanadi", async () => {
    expect((await schoolReq(t, w.director, 'GET', '/settings/attendance')).json()).toMatchObject({ absenceMode: 'AUTO', rollCallWindowMinutes: 20 });
    expect((await setMode('ROLLCALL', 14)).statusCode).toBe(400);
    expect((await setMode('ROLLCALL', 31)).statusCode).toBe(400);
    expect((await schoolReq(t, w.homeroom, 'PUT', '/settings/attendance', { absenceMode: 'ROLLCALL', rollCallWindowMinutes: 20 })).statusCode).toBe(403);
    const res = await setMode('SHADOW', 25);
    expect(res.json()).toMatchObject({ absenceMode: 'SHADOW', rollCallWindowMinutes: 25, absenceModeChangedAt: expect.any(String) });
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'attendance.settings' } })).toBe(1);
  });

  it("AUTO: yo'qlama yo'q — ro'yxat bo'sh, tasdiq 409 ROLLCALL_OFF", async () => {
    expect((await current(teacher)).items).toEqual([]);
    expect((await confirm(teacher)).json()).toMatchObject({ statusCode: 409, code: 'ROLLCALL_OFF' });
  });

  it("AT-U39 (ROLLCALL): kirmagan — kelmadi (ota-onaga darhol), «Darsda» — PRESENT (kartasiz), kirgan — o'zgarmaydi, «Darsda yo'q» — ziddiyat", async () => {
    await setMode('ROLLCALL');
    await cardArrival(w.malika, '07:55');
    await cardArrival(olim, '07:58');

    const view = (await current(teacher)).items;
    expect(view).toHaveLength(1);
    expect(view[0]).toMatchObject({ classId: w.classA, status: 'OPEN', lessonStart: '08:00', closesAt: '08:20', doorData: true });
    const outcome = (id: string) => view[0]!.students.find((s) => s.id === id)!.outcome;
    expect([outcome(w.vali), outcome(w.malika), outcome(olim), outcome(zarina)]).toEqual(['ABSENT', 'IN_CLASS', 'IN_CLASS', 'ABSENT']);
    // Sinf rahbari — oluvchi emas (darsning o'qituvchisi bor).
    expect((await current(homeroom)).items).toEqual([]);
    expect((await confirm(homeroom)).statusCode).toBe(403);

    const res = await confirm(teacher, [
      { studentId: zarina, mark: 'IN_CLASS' },
      { studentId: w.malika, mark: 'NOT_IN_CLASS' },
    ]);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ status: 'CONFIRMED' });

    expect(await record(w.vali)).toMatchObject({ status: 'ABSENT', source: 'MANUAL', parentNotified: true });
    expect(await record(zarina)).toMatchObject({ status: 'PRESENT', source: 'MANUAL' });
    expect(await record(w.malika)).toMatchObject({ status: 'PRESENT', source: 'CARD' });
    expect(await record(olim)).toMatchObject({ source: 'CARD' });
    expect(t.fcm.pushesTo(w.parent.userId).map((p) => p.data?.kind)).toContain('ABSENT');

    expect(await t.prisma.schoolAttendanceConflict.findMany({ select: { studentId: true, kind: true, status: true } })).toEqual([
      { studentId: w.malika, kind: 'NOT_IN_CLASS', status: 'OPEN' },
    ]);
    expect(await t.prisma.schoolStaffPushQueue.findMany({ select: { staffId: true, kind: true, urgency: true } })).toEqual([
      { staffId: w.homeroom.staffId, kind: 'ATTENDANCE_CONFLICT', urgency: 'NOW' },
    ]);

    expect((await confirm(teacher)).json()).toMatchObject({ statusCode: 409, code: 'ROLLCALL_TAKEN' });
    expect((await current(teacher)).items[0]).toMatchObject({ status: 'CONFIRMED' });
  });

  it("SHADOW: yo'qlama faqat qayd etiladi — davomat, xabar va ziddiyat yo'q", async () => {
    await setMode('SHADOW');
    await cardArrival(w.malika, '07:55');
    const res = await confirm(teacher, [{ studentId: w.malika, mark: 'NOT_IN_CLASS' }]);
    expect(res.statusCode).toBe(201);
    const marks = await t.prisma.schoolRollCallMark.findMany({ select: { studentId: true, entered: true, outcome: true } });
    expect(marks).toEqual(
      expect.arrayContaining([
        { studentId: w.vali, entered: false, outcome: 'ABSENT' },
        { studentId: w.malika, entered: true, outcome: 'NOT_IN_CLASS' },
      ]),
    );
    expect(await record(w.vali)).toBeNull();
    expect(await t.prisma.schoolAttendanceConflict.count()).toBe(0);
    expect(t.fcm.pushesTo(w.parent.userId)).toEqual([]);
  });

  it("oyna: 1-dars boshlanishidan oldin — NOT_OPEN, +20 da — CLOSED; noto'g'ri belgi va begona o'quvchi — 400", async () => {
    await setMode('ROLLCALL');
    setNow(t, at(DAY, '07:59'));
    expect((await current(teacher)).items).toEqual([]);
    expect((await confirm(teacher)).json().code).toBe('ROLLCALL_NOT_OPEN');
    setNow(t, at(DAY, '08:20'));
    expect((await confirm(teacher)).json().code).toBe('ROLLCALL_CLOSED');

    setNow(t, at(DAY, '08:10'));
    await cardArrival(w.malika, '07:55');
    expect((await confirm(teacher, [{ studentId: w.malika, mark: 'ABSENT' }])).statusCode).toBe(400);
    expect((await confirm(teacher, [{ studentId: w.bek, mark: 'ABSENT' }])).statusCode).toBe(400);
    expect(await t.prisma.schoolRollCall.count()).toBe(0);
  });

  it("«Sababli» ustidan yozilmaydi; eshik ma'lumoti yo'q — hamma standart «Darsda»; darsning o'qituvchisi aniqlanmasa — sinf rahbari oladi", async () => {
    await setMode('ROLLCALL');
    await t.prisma.schoolTeachingAssignment.deleteMany({ where: { classId: w.classA } });
    await schoolReq(t, w.homeroom, 'POST', '/attendance/mark', { studentId: w.vali, status: 'EXCUSED', reason: 'Kasallik' });

    expect((await current(teacher)).items).toEqual([]);
    const view = (await current(homeroom)).items[0]!;
    expect(view.doorData).toBe(false);
    expect(view.students.find((s) => s.id === w.vali)!.outcome).toBe('EXCUSED');
    expect(view.students.filter((s) => s.id !== w.vali).map((s) => s.outcome)).toEqual(['IN_CLASS', 'IN_CLASS', 'IN_CLASS']);

    expect((await confirm(homeroom, [{ studentId: w.vali, mark: 'ABSENT' }])).statusCode).toBe(201);
    expect(await record(w.vali)).toMatchObject({ status: 'EXCUSED' });
    expect(await record(olim)).toMatchObject({ status: 'PRESENT', source: 'MANUAL' });
    expect(t.fcm.pushesTo(w.parent.userId).some((p) => p.data?.kind === 'ABSENT')).toBe(false);
  });
  it('AT-U40: ROLLCALL — tasdiqlanmagan sinfga «kelmadi» max(oyna oxiri, cron vaqti) da; SHADOW — AUTO kabi', async () => {
    // 7-A da 1-dars bugun 2-soat (08:55): oyna 09:15 gacha, cron vaqti 08:00 + 10 + 30 = 08:40.
    await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classA}`, { lessons: [{ weekday: 2, periodNo: 2, subject: 'math' }] });
    await setMode('ROLLCALL');
    await cardArrival(w.malika, '07:55');
    const sweep = (hhmm: string) => t.app.get(AttendanceAbsenceCron).sweep(at(DAY, hhmm));

    await sweep('08:45');
    expect(await record(w.vali)).toBeNull();
    await sweep('09:15');
    expect(await record(w.vali)).toMatchObject({ status: 'ABSENT', source: 'SYSTEM' });

    await t.prisma.schoolAttendance.deleteMany({ where: { source: 'SYSTEM' } });
    await setMode('SHADOW');
    await sweep('08:45');
    expect(await record(w.vali)).toMatchObject({ status: 'ABSENT', source: 'SYSTEM' });
  });

  it("cron yozgan «kelmadi»ni yo'qlama tuzatadi (tarix bilan, ota-onaga «keldi»); qo'lda belgilanganiga tegmaydi", async () => {
    await setMode('ROLLCALL');
    await t.prisma.schoolAttendance.create({ data: { schoolId: w.schoolId, date: DAY, studentId: w.vali, classId: w.classA, status: 'ABSENT', source: 'SYSTEM' } });
    await t.prisma.schoolAttendance.create({ data: { schoolId: w.schoolId, date: DAY, studentId: olim, classId: w.classA, status: 'ABSENT', source: 'MANUAL' } });
    expect((await confirm(teacher, [{ studentId: w.vali, mark: 'IN_CLASS' }, { studentId: olim, mark: 'IN_CLASS' }])).statusCode).toBe(201);

    const vali = await t.prisma.schoolAttendance.findUniqueOrThrow({ where: { studentId_date: { studentId: w.vali, date: DAY } }, include: { corrections: true } });
    expect(vali).toMatchObject({ status: 'PRESENT', source: 'MANUAL', corrections: [expect.objectContaining({ from: 'ABSENT', to: 'PRESENT', reason: "1-dars yo'qlamasi" })] });
    expect(t.fcm.pushesTo(w.parent.userId).map((p) => p.data?.kind)).toContain('ARRIVED');
    expect(await record(olim)).toMatchObject({ status: 'ABSENT', source: 'MANUAL' });
  });

  it("parallel ikki tasdiq — bittasi o'tadi, ikkinchisi 409; «Kechikdi» — LATE va ota-onaga odatdagi xabar", async () => {
    await setMode('ROLLCALL');
    await cardArrival(w.malika, '07:55');
    const results = await Promise.all([confirm(teacher, [{ studentId: w.vali, mark: 'LATE' }]), confirm(teacher, [{ studentId: w.vali, mark: 'LATE' }])]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect(await t.prisma.schoolRollCall.count()).toBe(1);
    expect(await record(w.vali)).toMatchObject({ status: 'LATE', source: 'MANUAL' });
    // Odatdagi «kechikdi» xabari (kelish turi, kechikish matni); «kelmadi» ketmaydi.
    expect(t.fcm.pushesTo(w.parent.userId).map((p) => p.data?.kind)).toEqual(['ARRIVED']);
  });

  it("boshqa o'qituvchi — 403 (yuklamasiz qo'lda bog'lash ham oluvchi qilmaydi), boshqa maktab sinfi — 404; oyna oxirgi daqiqasi ochiq", async () => {
    await setMode('ROLLCALL');
    const other = await mobileSessionFor(t, w.teacher.staffId);
    expect((await confirm(other)).statusCode).toBe(403);
    const foreign = await createSchool(t.prisma, 'begona-maktab');
    const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId: foreign.school.id } });
    const cls = await t.prisma.schoolClass.create({ data: { schoolId: foreign.school.id, grade: 9, letter: 'V', name: '9-V', shiftId: shift.id } });
    expect((await schoolReq(t, teacher, 'POST', '/attendance/roll-calls', { classId: cls.id, marks: [] })).statusCode).toBe(404);

    await t.prisma.schoolTimetableLesson.updateMany({ where: { classId: w.classA, periodNo: 1 }, data: { teacherStaffId: w.teacher.staffId, teacherPinned: true } });
    expect((await confirm(other)).statusCode).toBe(403);
    setNow(t, at(DAY, '08:19'));
    expect((await current(teacher)).items.map((i) => i.classId)).toEqual([w.classA]);
    expect((await confirm(teacher)).statusCode).toBe(201);
  });
});
