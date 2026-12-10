// TZ U37, U39, Q03 (P29c): 1-dars yo'qlamasi pushlari (dars boshida oluvchiga, +10 da eslatma; tasdiqlansa yoki oyna
// yopilsa — kutayotgani olinadi), dars o'rinbosarlari (panel, `timetable.manage`; yo'qlamani o'rinbosar oladi), ochiq
// «darsda yo'q» ziddiyati 15 daqiqada hal bo'lmasa — ota-onaga bir marta, va navbatchi lentasida «Darsda yo'q».

import { AttendanceArrivalService } from '../../src/school/attendance/attendance-arrival.service';
import { NotInClassParentCron } from '../../src/school/attendance/not-in-class.cron';
import { RollCallPushCron } from '../../src/school/attendance/roll-call-push.cron';
import { resetDb } from './db';
import { createParent } from './factories';
import { addStudent, at, DAY, linkGuardian, mobileSessionFor, seedWorld, Session, setNow, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createSchool, createStaff } from './school-fixtures';
import { createTestApp, TestApp } from './test-app';

/** DAY — seshanba; ertasi — chorshanba (7-A da 1-dars bor). */
const NEXT_DAY = '2026-10-21';

describe("1-dars yo'qlamasi: pushlar, o'rinbosarlar, Q03 (TZ U37, U39)", () => {
  let t: TestApp;
  let w: World;
  let mathId: string;
  let teacher: Session;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    w = await seedWorld(t);
    // 7-A da seshanba 1-dars (08:00–08:45) — matematika, uni dars yuklamasi bo'yicha alohida o'qituvchi o'tadi.
    const math = await createStaff(t.prisma, w.schoolId, 'TEACHER', 'matematik');
    mathId = math.id;
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: math.id, classId: w.classA, subject: 'MATH', startsOn: '2000-01-01' } });
    await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classA}`, {
      lessons: [
        { weekday: 2, periodNo: 1, subject: 'math' },
        { weekday: 2, periodNo: 2, subject: 'math' },
        { weekday: 3, periodNo: 1, subject: 'math' },
      ],
    });
    teacher = await mobileSessionFor(t, math.id);
    setNow(t, at(DAY, '07:30'));
  });

  afterAll(() => t.close());

  const setMode = (absenceMode: string) => schoolReq(t, w.director, 'PUT', '/settings/attendance', { absenceMode, rollCallWindowMinutes: 20 });
  const sweep = (hhmm: string) => t.app.get(RollCallPushCron).sweep(at(DAY, hhmm));
  const queue = () =>
    t.prisma.schoolStaffPushQueue.findMany({
      where: { kind: 'ROLLCALL' },
      orderBy: { createdAt: 'asc' },
      select: { staffId: true, dedupeKey: true, urgency: true, status: true, classId: true },
    });
  const key = (prefix: 'ROLLCALL' | 'ROLLCALL_REMINDER') => `${prefix}:${w.classA}:${DAY}`;
  const markSent = () => t.prisma.schoolStaffPushQueue.updateMany({ where: { kind: 'ROLLCALL', status: 'PENDING' }, data: { status: 'SENT', sentAt: new Date() } });
  const confirm = (s: Session, marks: Array<{ studentId: string; mark: string }> = []) =>
    schoolReq(t, s, 'POST', '/attendance/roll-calls', { classId: w.classA, marks });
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

  it('U37: dars boshida oluvchiga NOW push, +10 da eslatma, takror tick yangi push bermaydi; tasdiqlansa — kutayotgan eslatma olinadi', async () => {
    await setMode('ROLLCALL');
    expect(await sweep('07:59')).toMatchObject({ enqueued: 0 });
    expect(await queue()).toEqual([]);

    expect(await sweep('08:00')).toMatchObject({ enqueued: 1 });
    expect(await queue()).toEqual([{ staffId: mathId, dedupeKey: key('ROLLCALL'), urgency: 'NOW', status: 'PENDING', classId: w.classA }]);
    await markSent();
    await sweep('08:01');
    await sweep('08:09');
    expect(await queue()).toHaveLength(1);

    await sweep('08:10');
    expect((await queue()).map((q) => [q.dedupeKey, q.status])).toEqual([
      [key('ROLLCALL'), 'SENT'],
      [key('ROLLCALL_REMINDER'), 'PENDING'],
    ]);

    setNow(t, at(DAY, '08:11'));
    expect((await confirm(teacher)).statusCode).toBe(201);
    await sweep('08:11');
    expect((await queue()).map((q) => [q.dedupeKey, q.status])).toEqual([[key('ROLLCALL'), 'SENT']]);
    await sweep('08:12');
    expect(await queue()).toHaveLength(1);
  });

  it("AUTO — push yo'q; SHADOW — bor; o'qituvchi aniqlanmasa — sinf rahbariga; oyna yopilsa ushlangan push ham olinadi", async () => {
    await sweep('08:00');
    expect(await queue()).toEqual([]);

    await setMode('SHADOW');
    await t.prisma.schoolTeachingAssignment.deleteMany({ where: { classId: w.classA } });
    await sweep('08:00');
    expect(await queue()).toEqual([expect.objectContaining({ staffId: w.homeroom.staffId, dedupeKey: key('ROLLCALL') })]);

    await t.prisma.schoolStaffPushQueue.updateMany({ where: { kind: 'ROLLCALL' }, data: { status: 'HELD', holdReason: 'QUIET', heldAt: new Date() } });
    await sweep('08:20');
    expect(await queue()).toEqual([]);
  });

  it("ikki sinf: har biriga o'z pushi (`step` bilan); yuborilmagan boshlanish eslatma bilan almashadi; bir sinf tasdig'i boshqasinikiga tegmaydi; AUTO ga qaytsa — hammasi olinadi", async () => {
    await setMode('ROLLCALL');
    await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classB}`, { lessons: [{ weekday: 2, periodNo: 1, subject: 'english' }] });
    await sweep('08:00');
    // Sinf id'lari tasodifiy — tartib ikkala tomonda bir xil (JS) solishtiruvchi bilan.
    const sorted = <T extends unknown[]>(rows: T[]) => [...rows].sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1));
    const data = async () =>
      sorted((await t.prisma.schoolStaffPushQueue.findMany({ where: { kind: 'ROLLCALL' }, select: { dedupeKey: true, staffId: true, data: true } })).map((q) => [q.dedupeKey, q.staffId, q.data]));
    // 8-B da o'qituvchi aniqlanmaydi va sinf rahbari yo'q — push yo'q; rahbar tayinlansa — unga.
    expect(await data()).toEqual([[key('ROLLCALL'), mathId, { classId: w.classA, step: 'START' }]]);
    await t.prisma.schoolClass.update({ where: { id: w.classB }, data: { homeroomStaffId: w.teacher.staffId } });
    await sweep('08:01');
    expect(await data()).toEqual(sorted([
      [key('ROLLCALL'), mathId, { classId: w.classA, step: 'START' }],
      [`ROLLCALL:${w.classB}:${DAY}`, w.teacher.staffId, { classId: w.classB, step: 'START' }],
    ]));

    // Boshlanish hali yuborilmagan (masalan sokin vaqtda ushlangan) — +10 da eslatma uning o'rnini oladi.
    await sweep('08:10');
    expect(await data()).toEqual(sorted([
      [`ROLLCALL_REMINDER:${w.classA}:${DAY}`, mathId, { classId: w.classA, step: 'REMINDER' }],
      [`ROLLCALL_REMINDER:${w.classB}:${DAY}`, w.teacher.staffId, { classId: w.classB, step: 'REMINDER' }],
    ]));

    setNow(t, at(DAY, '08:11'));
    expect((await confirm(teacher)).statusCode).toBe(201);
    await sweep('08:11');
    expect((await data()).map(([k]) => k)).toEqual([`ROLLCALL_REMINDER:${w.classB}:${DAY}`]);

    await setMode('AUTO');
    expect(await sweep('08:12')).toMatchObject({ cancelled: 1 });
    expect(await data()).toEqual([]);
  });

  it("o'rinbosar: panelda tayinlanadi, yo'qlamani u oladi (push ham unga, eski oluvchinikidan olinadi); darsning o'qituvchisi endi oluvchi emas", async () => {
    await setMode('ROLLCALL');
    await sweep('08:00');
    expect((await queue()).map((q) => q.staffId)).toEqual([mathId]);

    const created = await schoolReq(t, w.homeroom, 'POST', '/timetable/substitutions', { classId: w.classA, date: DAY, periodNo: 1, staffId: w.teacher.staffId });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ classId: w.classA, className: '7-A', date: DAY, periodNo: 1, subject: 'math', staffId: w.teacher.staffId, staffName: expect.any(String) });

    await sweep('08:01');
    expect((await queue()).map((q) => [q.staffId, q.dedupeKey])).toEqual([[w.teacher.staffId, key('ROLLCALL')]]);

    setNow(t, at(DAY, '08:05'));
    const substitute = await mobileSessionFor(t, w.teacher.staffId);
    const mine = (await schoolReq(t, substitute, 'GET', '/attendance/roll-calls/current')).json() as { items: Array<{ classId: string }> };
    expect(mine.items.map((i) => i.classId)).toEqual([w.classA]);
    expect((await schoolReq(t, teacher, 'GET', '/attendance/roll-calls/current')).json().items).toEqual([]);
    expect((await confirm(teacher)).statusCode).toBe(403);
    expect((await confirm(substitute)).statusCode).toBe(201);

    const list = await schoolReq(t, w.homeroom, 'GET', `/timetable/substitutions?classId=${w.classA}`);
    expect(list.statusCode).toBe(200);
    expect(list.json().items).toEqual([expect.objectContaining({ id: created.json().id, staffId: w.teacher.staffId })]);
    const options = list.json().staff.map((s: { staffId: string }) => s.staffId);
    expect(options).toEqual(expect.arrayContaining([mathId, w.teacher.staffId]));
    expect(options).not.toContain(w.psych.staffId);
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'timetable.substitute' } })).toBe(1);
  });

  it("o'rinbosar: huquq, doira va tekshiruvlar; o'chirish — jurnalda, o'tgan kunniki — 409", async () => {
    const post = (s: Session, body: object) =>
      schoolReq(t, s, 'POST', '/timetable/substitutions', { classId: w.classA, date: DAY, periodNo: 1, staffId: w.teacher.staffId, ...body });
    expect((await post(w.teacher, {})).statusCode).toBe(403);
    expect((await post(w.duty, {})).statusCode).toBe(403);
    expect((await post(w.homeroom, { classId: w.classB })).statusCode).toBe(403);
    expect((await post(w.admin, { classId: 'yoq' })).statusCode).toBe(404);
    expect((await post(w.admin, { date: '2026-10-19' })).json()).toMatchObject({ statusCode: 400, message: 'date: errors.substitution.outOfRange' });
    expect((await post(w.admin, { date: '2026-10-25' })).json()).toMatchObject({ statusCode: 400, message: 'date: errors.substitution.notSchoolDay' });
    expect((await post(w.admin, { periodNo: 3 })).json()).toMatchObject({ statusCode: 400, message: 'periodNo: errors.substitution.noLesson' });
    expect((await post(w.admin, { staffId: w.psych.staffId })).json()).toMatchObject({ statusCode: 400, message: 'staffId: errors.substitution.staff' });
    const foreign = await createSchool(t.prisma, 'begona-maktab');
    expect((await post(w.admin, { staffId: foreign.director.id })).statusCode).toBe(400);
    const foreignShift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId: foreign.school.id } });
    const foreignClass = await t.prisma.schoolClass.create({ data: { schoolId: foreign.school.id, grade: 9, letter: 'V', name: '9-V', shiftId: foreignShift.id } });
    expect((await post(w.admin, { classId: foreignClass.id })).statusCode).toBe(404);
    expect((await post(w.admin, { date: 'ertaga' })).statusCode).toBe(400);
    expect(await t.prisma.schoolSubstitution.count()).toBe(0);

    const today = await post(w.admin, {});
    expect(today.statusCode).toBe(201);
    expect((await post(w.admin, { staffId: mathId })).json()).toMatchObject({ statusCode: 409 });
    const tomorrow = await post(w.admin, { date: NEXT_DAY });
    expect(tomorrow.statusCode).toBe(201);

    // Sinf rahbari boshqa sinf o'rinbosarlarini ko'rmaydi va o'chira olmaydi.
    await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classB}`, { lessons: [{ weekday: 2, periodNo: 1, subject: 'english' }] });
    const other = await schoolReq(t, w.admin, 'POST', '/timetable/substitutions', { classId: w.classB, date: DAY, periodNo: 1, staffId: mathId });
    expect(other.statusCode).toBe(201);
    const homeroomList = (await schoolReq(t, w.homeroom, 'GET', '/timetable/substitutions')).json().items as Array<{ classId: string }>;
    expect(homeroomList.map((i) => i.classId)).toEqual([w.classA, w.classA]);
    expect((await schoolReq(t, w.homeroom, 'DELETE', `/timetable/substitutions/${other.json().id}`)).statusCode).toBe(403);

    expect((await schoolReq(t, w.homeroom, 'DELETE', `/timetable/substitutions/${tomorrow.json().id}`)).statusCode).toBe(200);
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'timetable.substituteRemove' } })).toBe(1);
    setNow(t, at(NEXT_DAY, '07:30'));
    expect((await schoolReq(t, w.admin, 'DELETE', `/timetable/substitutions/${today.json().id}`)).statusCode).toBe(409);
    expect((await schoolReq(t, w.homeroom, 'GET', '/timetable/substitutions')).json().items).toEqual([]);
  });

  it("Q03: ochiq «darsda yo'q» 15 daqiqada hal bo'lmasa — ota-onaga bir marta, kirish vaqti bilan; hal bo'lgani — yo'q", async () => {
    await setMode('ROLLCALL');
    const olim = (await addStudent(t, w.schoolId, w.classA, 'Karimov', 'Olim')).id;
    const parent2 = await createParent(t.prisma);
    await linkGuardian(t, w.schoolId, olim, parent2);
    await cardArrival(w.vali, '07:52');
    await cardArrival(olim, '07:54');
    t.fcm.reset();

    setNow(t, at(DAY, '08:05'));
    const res = await confirm(teacher, [
      { studentId: w.vali, mark: 'NOT_IN_CLASS' },
      { studentId: olim, mark: 'NOT_IN_CLASS' },
    ]);
    expect(res.statusCode).toBe(201);
    const olimConflict = await t.prisma.schoolAttendanceConflict.findFirstOrThrow({ where: { studentId: olim } });
    setNow(t, at(DAY, '08:10'));
    expect((await schoolReq(t, w.homeroom, 'POST', `/attendance/conflicts/${olimConflict.id}/resolve`, {})).statusCode).toBe(200);

    const notify = (hhmm: string) => t.app.get(NotInClassParentCron).sweep(at(DAY, hhmm));
    // Ilova ro'yxatida xabar ketgan payt — server yozgani (taxmin emas); ketmaguncha `null`.
    const listedNotifiedAt = async () =>
      ((await schoolReq(t, w.homeroom, 'GET', '/attendance/conflicts')).json() as Array<{ studentId: string; parentNotifiedAt: string | null }>).find(
        (c) => c.studentId === w.vali,
      )?.parentNotifiedAt;
    expect(await notify('08:19')).toBe(0);
    expect(t.fcm.pushesTo(w.parent.userId)).toEqual([]);
    expect(await listedNotifiedAt()).toBeNull();

    expect(await notify('08:20')).toBe(1);
    expect(await listedNotifiedAt()).toBe(at(DAY, '08:20').toISOString());
    const pushes = t.fcm.pushesTo(w.parent.userId);
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ data: { type: 'school_attendance', kind: 'NOT_IN_CLASS', studentId: w.vali, date: DAY } });
    expect(pushes[0]!.body).toContain('07:52');
    expect(pushes[0]!.body).toContain("1-darsda yo'q");
    expect(await t.prisma.schoolAttendanceConflict.findFirstOrThrow({ where: { studentId: w.vali } })).toMatchObject({
      status: 'OPEN',
      parentNotifiedAt: expect.any(Date),
    });

    expect(await notify('08:25')).toBe(0);
    expect(t.fcm.pushesTo(w.parent.userId)).toHaveLength(1);
    expect(t.fcm.pushesTo(parent2.userId)).toEqual([]);
  });

  it("Q03: yuborib bo'lmasa (FCM xatosi) — belgi qaytadi va keyingi daqiqada qayta urinadi; ilovada ota-onasi yo'q — bir marta yopiladi", async () => {
    await setMode('ROLLCALL');
    await cardArrival(w.vali, '07:52');
    await cardArrival(w.malika, '07:53');
    setNow(t, at(DAY, '08:05'));
    expect((await confirm(teacher, [{ studentId: w.vali, mark: 'NOT_IN_CLASS' }, { studentId: w.malika, mark: 'NOT_IN_CLASS' }])).statusCode).toBe(201);
    t.fcm.reset();
    const notify = (hhmm: string) => t.app.get(NotInClassParentCron).sweep(at(DAY, hhmm));
    const notifiedAt = async (studentId: string) => (await t.prisma.schoolAttendanceConflict.findFirstOrThrow({ where: { studentId } })).parentNotifiedAt;

    const spy = jest.spyOn(t.fcm, 'sendPushToUser').mockResolvedValueOnce({ sent: 0, failed: 1, invalidTokens: [] });
    try {
      // Malika — ilovada ota-onasi yo'q: oluvchisiz, qayta urinilmaydi; Vali — FCM xatosi: keyingi daqiqada qayta.
      expect(await notify('08:20')).toBe(1);
      expect(await notifiedAt(w.vali)).toBeNull();
      expect(await notifiedAt(w.malika)).toEqual(expect.any(Date));
      expect(await notify('08:21')).toBe(1);
      expect(await notifiedAt(w.vali)).toEqual(expect.any(Date));
      expect(spy).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
    expect(await notify('08:22')).toBe(0);
  });

  it("U39: «Darsda yo'q» navbatchi lentasida (ism, sinf, vaqt); fan o'qituvchisida yo'q; hal bo'lsa — lentadan tushadi", async () => {
    await setMode('ROLLCALL');
    await cardArrival(w.malika, '07:55');
    setNow(t, at(DAY, '08:06'));
    expect((await confirm(teacher, [{ studentId: w.malika, mark: 'NOT_IN_CLASS' }])).statusCode).toBe(201);

    const feed = async (s: Session) => (await schoolReq(t, s, 'GET', '/notifications/feed')).json() as Array<{ kind: string; params: Record<string, unknown> }>;
    const notInClass = (items: Array<{ kind: string }>) => items.filter((n) => n.kind === 'STUDENT_NOT_IN_CLASS');
    expect(notInClass(await feed(w.duty))).toEqual([expect.objectContaining({ params: { studentName: 'Karimova Malika', className: '7-A', time: '08:06' } })]);
    expect(notInClass(await feed(w.homeroom))).toHaveLength(1);
    expect(notInClass(await feed(w.teacher))).toEqual([]);

    const conflict = await t.prisma.schoolAttendanceConflict.findFirstOrThrow({ where: { studentId: w.malika } });
    expect((await schoolReq(t, w.homeroom, 'POST', `/attendance/conflicts/${conflict.id}/resolve`, {})).statusCode).toBe(200);
    expect(notInClass(await feed(w.duty))).toEqual([]);
  });
});
