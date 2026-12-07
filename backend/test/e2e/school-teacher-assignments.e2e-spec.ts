// O'qituvchi ilovasidan uy ishi (TZ U20–U22, P20a): fan — dars yuklamasidan; muddat berilmasa — shu fanning keyingi darsi;
// 1–4-sinflarda maktab yoqmaguncha ilovadan berilmaydi; «Mening topshiriqlarim» (sahifalangan, ishlar soni bilan);
// faqat o'z topshirig'ini tahrirlash; telefonda boshqaning topshirig'idagi ishlar ko'rinmaydi.

import { SchoolTokensService } from '../../src/school/auth/school-tokens.service';
import { resetDb } from './db';
import { addStudent, at, DAY, seedWorld, Session, setNow, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

const written = (classIds: string[], extra: object = {}) => ({ materialId: 'written', title: 'Matematika: uy ishi', classIds, ...extra });
const lesson = (weekday: number, periodNo: number, subject: string) => ({ weekday, periodNo, subject });

describe('School teacher assignments (P20a)', () => {
  let t: TestApp;
  let w: World;
  let phone: Session;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    // 8-B matematika o'qituvchisi; 8-B jadvalida matematika — seshanba va payshanba.
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { subject: 'MATH' } });
    await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classB}`, { lessons: [lesson(2, 1, 'math'), lesson(4, 1, 'math'), lesson(3, 1, 'english')] });
    setNow(t, at(DAY, '10:00')); // seshanba
    phone = await mobile(w.teacher.staffId);
  });

  afterAll(() => t.close());

  async function mobile(staffId: string): Promise<Session> {
    const staff = await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staffId } });
    const session = await t.prisma.schoolStaffSession.create({
      data: { schoolId: staff.schoolId, staffId, channel: 'MOBILE', tokenHash: `asg-${staffId}-${Date.now()}`, expiresAt: new Date(Date.now() + 3_600_000) },
    });
    const token = t.app.get(SchoolTokensService).signAccess({ sub: staffId, sch: staff.schoolId, sid: session.id, tv: staff.tokenVersion });
    return { token, staffId };
  }
  const create = (s: Session, body: object) => schoolReq(t, s, 'POST', '/learning/assignments', body);

  it("from the phone: the subject from my teaching load; no due date — the subject's next lesson", async () => {
    const res = await create(phone, written([w.classB], { subjectKey: 'MATH' }));
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ subjectKey: 'MATH', dueDate: '2026-10-22' });

    expect((await create(phone, written([w.classB], { subjectKey: 'PHYSICS' }))).statusCode).toBe(400);
    // Telefondan fan majburiy (dars yuklamasidan tanlanadi).
    expect((await create(phone, written([w.classB]))).statusCode).toBe(400);
    // Boshlang'ich (PRIMARY) yuklamali o'qituvchi — sinfdagi istalgan fan (P16 qoidasi bilan bir xil).
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { subject: 'PRIMARY' } });
    expect((await create(phone, written([w.classB], { subjectKey: 'NATIVE', dueDate: '2026-10-23' }))).statusCode).toBe(201);
    // Rahbar o'z sinfida istalgan fan; direktor — hammasi.
    expect((await create(w.homeroom, written([w.classA], { subjectKey: 'PHYSICS', dueDate: '2026-10-23' }))).statusCode).toBe(201);
    expect((await create(w.director, written([w.classB], { subjectKey: 'PHYSICS', dueDate: '2026-10-23' }))).statusCode).toBe(201);
  });

  it('grades 1–4: refused from the phone until the school enables primary homework', async () => {
    const shift = await t.prisma.schoolClass.findUniqueOrThrow({ where: { id: w.classB }, select: { shiftId: true } });
    const primary = await t.prisma.schoolClass.create({ data: { schoolId: w.schoolId, grade: 3, letter: 'A', name: '3-A', shiftId: shift.shiftId } });
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: w.teacher.staffId, classId: primary.id, subject: 'MATH', startsOn: '2000-01-01' } });
    phone = await mobile(w.teacher.staffId);

    const off = await create(phone, written([primary.id], { subjectKey: 'MATH' }));
    expect(off.statusCode).toBe(403);
    expect(off.json()).toMatchObject({ code: 'PRIMARY_HOMEWORK_OFF' });
    await t.prisma.school.update({ where: { id: w.schoolId }, data: { primaryHomework: true } });
    expect((await create(phone, written([primary.id], { subjectKey: 'MATH' }))).statusCode).toBe(201);
  });

  it('P20c: the panel switch (PUT /info, settings.manage) turns grades 1–4 homework from the phone on and off; audited', async () => {
    const shift = await t.prisma.schoolClass.findUniqueOrThrow({ where: { id: w.classB }, select: { shiftId: true } });
    const primary = await t.prisma.schoolClass.create({ data: { schoolId: w.schoolId, grade: 3, letter: 'A', name: '3-A', shiftId: shift.shiftId } });
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: w.teacher.staffId, classId: primary.id, subject: 'MATH', startsOn: '2000-01-01' } });
    phone = await mobile(w.teacher.staffId);
    const info = await schoolReq(t, w.director, 'GET', '/info');
    expect(info.json().school).toMatchObject({ primaryHomework: false });
    const { name, shortName, city, address, phone: tel, academicYear, lateAfterMinutes } = info.json().school;
    const profile = { name, shortName, city: city || 'Toshkent', address, phone: tel, academicYear, lateAfterMinutes };
    const put = (s: Session, primaryHomework?: boolean) => schoolReq(t, s, 'PUT', '/info', { ...profile, ...(primaryHomework !== undefined && { primaryHomework }) });

    // Faqat settings.manage; o'qituvchi — 403, bayroq o'zgarmaydi.
    expect((await put(w.homeroom, true)).statusCode).toBe(403);
    expect((await create(phone, written([primary.id], { subjectKey: 'MATH' }))).json()).toMatchObject({ code: 'PRIMARY_HOMEWORK_OFF' });

    const on = await put(w.director, true);
    expect(on.statusCode).toBe(200);
    expect(on.json()).toMatchObject({ primaryHomework: true });
    expect((await create(phone, written([primary.id], { subjectKey: 'MATH' }))).statusCode).toBe(201);
    const audit = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { schoolId: w.schoolId, action: 'school.update' }, orderBy: { at: 'desc' } });
    expect(audit.params).toMatchObject({ primaryHomework: 'on' });
    expect(audit.summary).toContain('1–4');

    // Bayroqsiz profil saqlansa — o'zgarmaydi (eski panel oynasi uni o'chirib qo'ymasin).
    expect((await put(w.director)).json()).toMatchObject({ primaryHomework: true });
    expect((await put(w.admin, false)).statusCode).toBe(403);
    expect((await put(w.director, false)).json()).toMatchObject({ primaryHomework: false });
    expect((await create(phone, written([primary.id], { subjectKey: 'MATH' }))).statusCode).toBe(403);
    expect((await schoolReq(t, w.director, 'PUT', '/info', { ...profile, primaryHomework: 'ha' })).statusCode).toBe(400);
  });

  it('P20c: a flag-only PUT /info changes just the flag (the panel switch) — even when the stored profile would not validate', async () => {
    await t.prisma.school.update({ where: { id: w.schoolId }, data: { city: '' } });
    const before = (await schoolReq(t, w.director, 'GET', '/info')).json().school;
    const flagOnly = (s: Session, body: object) => schoolReq(t, s, 'PUT', '/info', body);

    expect((await flagOnly(w.homeroom, { primaryHomework: true })).statusCode).toBe(403);
    const on = await flagOnly(w.director, { primaryHomework: true });
    expect(on.statusCode).toBe(200);
    expect(on.json()).toEqual({ ...before, primaryHomework: true });
    const audit = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { schoolId: w.schoolId, action: 'school.update' }, orderBy: { at: 'desc' } });
    expect(audit.params).toMatchObject({ primaryHomework: 'on' });

    // Bayroqdan boshqa maydon qo'shilsa — oddiy profil tekshiruvi (bo'sh shahar — 400); noto'g'ri tur — 400.
    expect((await flagOnly(w.director, { primaryHomework: false, name: 'Boshqa' })).statusCode).toBe(400);
    expect((await flagOnly(w.director, { primaryHomework: 'ha' })).statusCode).toBe(400);
    expect((await flagOnly(w.director, {})).statusCode).toBe(400);
  });

  it('my assignments: only mine, newest first, paged, with work counts and the pending-review filter', async () => {
    const mine = (await create(phone, written([w.classB], { subjectKey: 'MATH' }))).json().id as string;
    await create(phone, written([w.classB], { subjectKey: 'MATH', title: 'Ikkinchi', dueDate: '2026-10-29' }));
    await create(w.director, written([w.classB], { dueDate: '2026-10-23' }));
    await t.prisma.schoolHomeworkSubmission.create({ data: { assignmentId: mine, studentId: w.bek } });
    // Arxivlangan o'quvchining ishi sanalmaydi (tekshirish ekrani bilan bir xil).
    const archived = await addStudent(t, w.schoolId, w.classB, 'Arxiv', 'Olim');
    await t.prisma.schoolStudent.update({ where: { id: archived.id }, data: { archived: true } });
    await t.prisma.schoolHomeworkSubmission.create({ data: { assignmentId: mine, studentId: archived.id } });

    const page = (await schoolReq(t, phone, 'GET', '/learning/my-assignments?page=1')).json();
    expect(page).toMatchObject({ page: 1, total: 2 });
    expect(page.items.map((i: { title: string }) => i.title)).toEqual(['Ikkinchi', 'Matematika: uy ishi']);
    expect(page.items[1]).toMatchObject({ id: mine, subjectKey: 'MATH', classNames: ['8-B'], counts: { submitted: 1, accepted: 0, returned: 0 } });

    const pending = (await schoolReq(t, phone, 'GET', '/learning/my-assignments?pendingReview=true')).json();
    expect(pending.items.map((i: { id: string }) => i.id)).toEqual([mine]);
    expect((await schoolReq(t, phone, 'GET', '/learning/my-assignments?page=0')).statusCode).toBe(400);
  });

  it("PATCH only my own; on the phone another teacher's submissions are closed", async () => {
    const mine = (await create(phone, written([w.classB], { subjectKey: 'MATH' }))).json().id as string;
    const patched = await schoolReq(t, phone, 'PATCH', `/learning/assignments/${mine}`, { title: 'Yangi sarlavha', note: 'Daftarga', dueDate: '2026-10-29' });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ title: 'Yangi sarlavha', note: 'Daftarga', dueDate: '2026-10-29' });
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'learning.update' } })).toBe(1);
    expect((await schoolReq(t, phone, 'PATCH', `/learning/assignments/${mine}`, { dueDate: '2026-10-01' })).statusCode).toBe(400);
    expect((await schoolReq(t, phone, 'PATCH', `/learning/assignments/${mine}`, {})).statusCode).toBe(400);

    const others = (await create(w.director, written([w.classB], { dueDate: '2026-10-23' }))).json().id as string;
    expect((await schoolReq(t, phone, 'PATCH', `/learning/assignments/${others}`, { title: 'X' })).statusCode).toBe(403);
    expect((await schoolReq(t, phone, 'GET', `/learning/assignments/${others}/submissions`)).statusCode).toBe(403);
    expect((await schoolReq(t, w.teacher, 'GET', `/learning/assignments/${others}/submissions`)).statusCode).toBe(200);
    expect((await schoolReq(t, phone, 'GET', `/learning/assignments/${mine}/submissions`)).statusCode).toBe(200);

    // Muddati o'tgan topshiriq: o'sha muddat bilan faqat izohni tahrirlash mumkin.
    setNow(t, at('2026-10-30', '10:00'));
    expect((await schoolReq(t, phone, 'PATCH', `/learning/assignments/${mine}`, { note: 'Tuzatildi', dueDate: '2026-10-29' })).statusCode).toBe(200);
  });
});
