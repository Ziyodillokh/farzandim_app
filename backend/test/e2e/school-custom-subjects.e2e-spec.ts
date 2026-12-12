// Maktabning o'z fanlari (`/school/custom-subjects`): ruxsat (ko'rish / qo'shish — teaching.manage yoki timetable.manage,
// o'chirish — faqat teaching.manage), takrorsiz qo'shish, lug'atdagi fan — 409, dars yuklamasida `OTHER` + maktab fani,
// ishlatilgan fanni o'chirib bo'lmaydi, boshqa maktab fani — rad, dars jadvali o'qituvchisi maktab fani nomi bo'yicha.

import { resetDb } from './db';
import { seedWorld, Session, sessionFor, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createSchool } from './school-fixtures';
import { createTestApp, TestApp } from './test-app';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

describe('School maktab fanlari', () => {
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

  const subjects = (s: Session, method: Method, url = '', payload?: object) => schoolReq(t, s, method, `/custom-subjects${url}`, payload);
  const teaching = (s: Session, method: Method, url = '', payload?: object) => schoolReq(t, s, method, `/teaching-assignments${url}`, payload);
  const add = async (name: string, who: Session = w.director) => {
    const res = await subjects(who, 'POST', '', { name });
    expect(res.statusCode).toBe(201);
    return res.json() as { id: string; name: string; inUse: boolean };
  };

  it('ruxsat: direktor va admin hammasini, sinf rahbari ko\'radi va qo\'shadi (jadval uchun), lekin o\'chirmaydi; boshqalar — 403', async () => {
    const arabic = await add('Arab tili');
    for (const who of [w.director, w.admin, w.homeroom]) expect((await subjects(who, 'GET')).statusCode).toBe(200);
    expect((await subjects(w.homeroom, 'POST', '', { name: 'Robototexnika' })).statusCode).toBe(201);
    expect((await subjects(w.homeroom, 'DELETE', `/${arabic.id}`)).statusCode).toBe(403);
    for (const who of [w.teacher, w.duty, w.psych]) {
      expect((await subjects(who, 'GET')).statusCode).toBe(403);
      expect((await subjects(who, 'POST', '', { name: 'Xitoy tili' })).statusCode).toBe(403);
    }
    expect((await subjects(w.admin, 'DELETE', `/${arabic.id}`)).statusCode).toBe(204);
    expect((await subjects(w.director, 'GET')).json()).toEqual([{ id: expect.any(String), name: 'Robototexnika', inUse: false }]);
  });

  it("qo'shish: bo'shliqlar tozalanadi, shu nomli fan qayta yaratilmaydi, nom bo'yicha tartib, lug'atdagi fan — 409", async () => {
    const robotics = await add('  Robototexnika ');
    const arabic = await add('Arab   tili');
    expect(arabic).toEqual({ id: expect.any(String), name: 'Arab tili', inUse: false });
    expect(await add('ARAB TILI')).toEqual(arabic);
    expect((await subjects(w.director, 'GET')).json()).toEqual([arabic, robotics]);

    const builtin = await subjects(w.director, 'POST', '', { name: 'oʻzbek  tili' });
    expect(builtin.statusCode).toBe(409);
    expect(builtin.json()).toMatchObject({ code: 'SUBJECT_BUILTIN', subject: 'UZBEK' });
    const tooShort = await subjects(w.director, 'POST', '', { name: ' A ' });
    expect(tooShort.statusCode).toBe(400);
    expect(tooShort.json()).toMatchObject({ code: 'VALIDATION', message: 'name: errors.form.tooShort' });
    expect(await t.prisma.schoolCustomSubject.count()).toBe(2);

    const audit = await t.prisma.schoolAuditLog.findMany({ where: { schoolId: w.schoolId, action: 'subject.create' } });
    expect(audit.map((a) => a.params)).toEqual(expect.arrayContaining([{ name: 'Arab tili' }, { name: 'Robototexnika' }]));
    expect(audit).toHaveLength(2);
  });

  it("dars yuklamasi: OTHER + maktab fani, nomi qatorda; turli fanlar takror emas; ishlatilgan fan o'chmaydi", async () => {
    const arabic = await add('Arab tili');
    const robotics = await add('Robototexnika');
    const body = { staffId: w.teacher.staffId, classId: w.classA, subject: 'OTHER' };

    const created = await teaching(w.director, 'POST', '', { ...body, customSubjectId: arabic.id });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ subject: 'OTHER', customSubjectId: arabic.id, subjectName: 'Arab tili' });
    expect((await teaching(w.director, 'POST', '', { ...body, customSubjectId: robotics.id })).statusCode).toBe(201);
    const duplicate = await teaching(w.director, 'POST', '', { ...body, customSubjectId: arabic.id });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json()).toMatchObject({ code: 'TEACHING_DUPLICATE' });
    const withCatalogue = await teaching(w.director, 'POST', '', { ...body, subject: 'MATH', customSubjectId: arabic.id });
    expect(withCatalogue.statusCode).toBe(400);

    const list = (await teaching(w.director, 'GET', `?classId=${w.classA}`)).json() as Array<{ subjectName: string | null }>;
    expect(list.map((r) => r.subjectName)).toEqual(['Arab tili', 'Robototexnika']);
    expect((await subjects(w.director, 'GET')).json()).toEqual([
      { ...arabic, inUse: true },
      { ...robotics, inUse: true },
    ]);

    const inUse = await subjects(w.director, 'DELETE', `/${arabic.id}`);
    expect(inUse.statusCode).toBe(409);
    expect(inUse.json()).toMatchObject({ code: 'SUBJECT_IN_USE' });

    // Lug'atdagi fanga o'tkazilsa — maktab fani olib tashlanadi; tugagan yuklama ham «ishlatilgan» hisoblanadi.
    const row = created.json() as { id: string };
    const toMath = await teaching(w.director, 'PATCH', `/${row.id}`, { subject: 'MATH' });
    expect(toMath.json()).toMatchObject({ subject: 'MATH', customSubjectId: null, subjectName: null });
    expect((await teaching(w.director, 'PATCH', `/${row.id}`, { customSubjectId: arabic.id })).json()).toMatchObject({
      subject: 'OTHER',
      subjectName: 'Arab tili',
    });
    await teaching(w.director, 'PATCH', `/${row.id}`, { end: true });
    expect((await subjects(w.director, 'DELETE', `/${arabic.id}`)).statusCode).toBe(409);

    // Ikki «teaching.assign» yozuvi bor (Arab tili, Robototexnika): tartibi kafolatlanmagan.
    const audit = await t.prisma.schoolAuditLog.findMany({ where: { schoolId: w.schoolId, action: 'teaching.assign' } });
    expect(audit.map((a) => a.params)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ subject: 'Arab tili' }),
        expect.objectContaining({ subject: 'Robototexnika' }),
      ]),
    );
    expect(audit).toHaveLength(2);
  });

  it('boshqa maktab: fani ko\'rinmaydi, yuklamaga berilmaydi va o\'chirilmaydi', async () => {
    const { director } = await createSchool(t.prisma, 'other-school');
    const otherDirector = await sessionFor(t, director.id);
    const foreign = (await subjects(otherDirector, 'POST', '', { name: 'Arab tili' })).json() as { id: string };
    expect((await subjects(w.director, 'GET')).json()).toEqual([]);

    const res = await teaching(w.director, 'POST', '', { staffId: w.teacher.staffId, classId: w.classA, subject: 'OTHER', customSubjectId: foreign.id });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ message: 'customSubjectId: errors.form.required' });
    expect((await subjects(w.director, 'DELETE', `/${foreign.id}`)).statusCode).toBe(404);
    expect(await t.prisma.schoolCustomSubject.count()).toBe(1);
  });

  it("dars jadvali: maktab fani nomidagi dars shu fanni o'tadigan o'qituvchiga bog'lanadi", async () => {
    const arabic = await add('Arab tili');
    await teaching(w.director, 'POST', '', { staffId: w.teacher.staffId, classId: w.classA, subject: 'OTHER', customSubjectId: arabic.id });
    const shift = await t.prisma.schoolClass.findUniqueOrThrow({ where: { id: w.classA }, select: { shift: true } });
    const weekday = shift.shift.weekdays[0];
    const save = await schoolReq(t, w.director, 'PUT', `/timetable/classes/${w.classA}`, { lessons: [{ weekday, periodNo: 1, subject: 'Arab tili' }] });
    expect(save.statusCode).toBe(200);
    const view = save.json() as {
      lessons: Array<{ subject: string; teacher: { staffId: string; source: string } | null }>;
      teachers: Array<{ staffId: string; subjects: string[]; customSubjects: string[] }>;
    };
    expect(view.lessons).toEqual([expect.objectContaining({ subject: 'Arab tili', teacher: expect.objectContaining({ staffId: w.teacher.staffId, source: 'AUTO' }) })]);
    expect(view.teachers).toEqual(expect.arrayContaining([expect.objectContaining({ staffId: w.teacher.staffId, customSubjects: ['Arab tili'] })]));
  });
});
