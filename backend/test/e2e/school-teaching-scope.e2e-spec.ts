// TZ P14: sinf doirasi ruxsatga bog'liq — fan o'qituvchisi ruxsatlari dars yuklamasi bor sinflarda, sinf rahbari
// ruxsatlari faqat o'z sinfida; yuklama muddati tugasa — kirish yo'qoladi; xodim formasi yuklamani yangilaydi.

import { addDays, tashkentDay } from '../../src/common/time/tashkent';
import { resetDb } from './db';
import { at, DAY, seedWorld, setNow, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

describe('School vakolat modeli (P14)', () => {
  let t: TestApp;
  let w: World;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    setNow(t, at(DAY, '08:30'));
  });

  afterAll(() => t.close());

  const teach = (staffId: string, classId: string, over: { startsOn?: string; endsOn?: string | null } = {}) =>
    t.prisma.schoolTeachingAssignment.create({
      data: { schoolId: w.schoolId, staffId, classId, subject: 'MATH', startsOn: over.startsOn ?? '2000-01-01', endsOn: over.endsOn ?? null },
    });

  it('7-A rahbari 8-B da dars bersa: 8-B ni ko\'radi (fan o\'qituvchisi), lekin davomat belgilay olmaydi (rahbar huquqi)', async () => {
    const detail = (classId: string) => schoolReq(t, w.homeroom, 'GET', `/classes/${classId}/detail`);
    const mark = (studentId: string) => schoolReq(t, w.homeroom, 'POST', '/attendance/mark', { studentId, status: 'PRESENT' });
    expect((await detail(w.classB)).statusCode).toBe(403);

    await teach(w.homeroom.staffId, w.classB);

    expect((await detail(w.classB)).statusCode).toBe(200);
    const students = (await schoolReq(t, w.homeroom, 'GET', `/students?classId=${w.classB}`)).json();
    expect(JSON.stringify(students)).toContain(w.bek);
    expect((await mark(w.bek)).statusCode).toBe(403);
    expect((await mark(w.vali)).statusCode).toBe(200);
  });

  it('o\'quvchi ma\'lumoti sinf bo\'yicha: dars beradigan sinfda — minimal (vasiysiz), o\'z sinfida — to\'liq', async () => {
    await t.prisma.schoolGuardian.create({
      data: { schoolId: w.schoolId, fullName: 'Rasulova Nodira', phone: '+998 90 111 22 33', relation: 'MOTHER', students: { create: { studentId: w.bek } } },
    });
    await teach(w.homeroom.staffId, w.classB);
    const student = (id: string) => schoolReq(t, w.homeroom, 'GET', `/students/${id}`);

    const own = (await student(w.vali)).json();
    const taught = (await student(w.bek)).json();
    expect(own.guardians.length).toBeGreaterThan(0);
    expect(taught.guardians).toEqual([]);
    expect(taught.deviceState).toBeNull();
    expect(taught.restricted).toBe(true);
    expect(own.restricted).toBe(false);
    expect(JSON.stringify(taught)).not.toContain('+998 90 111 22 33');
    const list = (await schoolReq(t, w.homeroom, 'GET', `/students?classId=${w.classB}`)).json();
    expect(JSON.stringify(list)).toContain(w.bek);
    expect(JSON.stringify(list)).not.toContain('Rasulova Nodira');
    // Direktor (butun maktab) — to'liq.
    expect((await schoolReq(t, w.director, 'GET', `/students/${w.bek}`)).json().guardians).toHaveLength(1);
  });

  it('fan o\'qituvchisi: muddati tugagan yuklama kirish bermaydi, faol yuklama beradi', async () => {
    const detail = () => schoolReq(t, w.teacher, 'GET', `/classes/${w.classA}/detail`);
    const yesterday = addDays(tashkentDay(), -1);
    await teach(w.teacher.staffId, w.classA, { endsOn: yesterday });
    expect((await detail()).statusCode).toBe(403);

    await teach(w.teacher.staffId, w.classA, { startsOn: addDays(tashkentDay(), 1) });
    expect((await detail()).statusCode).toBe(403);

    await teach(w.teacher.staffId, w.classA);
    expect((await detail()).statusCode).toBe(200);
    // Fan o'qituvchisi davomat belgilamaydi (ruxsati yo'q) — sinfdan qat'i nazar.
    expect((await schoolReq(t, w.teacher, 'POST', '/attendance/mark', { studentId: w.vali, status: 'PRESENT' })).statusCode).toBe(403);
  });

  it('o\'tish davri: xodim formasidagi sinflar fan o\'qituvchisining yuklamasini yaratadi va tugatadi', async () => {
    const body = (classIds: string[]) => ({ fullName: 'Rasulov Botir', position: 'Matematika o\'qituvchisi', role: 'TEACHER', phone: '+998901112233', classIds });
    const created = (await schoolReq(t, w.director, 'POST', '/staff', body([w.classA, w.classB]))).json();
    const active = () =>
      t.prisma.schoolTeachingAssignment.findMany({
        where: { staffId: created.id, OR: [{ endsOn: null }, { endsOn: { gte: tashkentDay() } }] },
        select: { classId: true, subject: true, createdById: true },
      });
    expect((await active()).map((a) => a.classId).sort()).toEqual([w.classA, w.classB].sort());
    expect((await active()).every((a) => a.subject === null && a.createdById === w.director.staffId)).toBe(true);

    expect((await schoolReq(t, w.director, 'PUT', `/staff/${created.id}`, body([w.classA]))).statusCode).toBe(200);
    expect((await active()).map((a) => a.classId)).toEqual([w.classA]);
    expect(await t.prisma.schoolTeachingAssignment.count({ where: { staffId: created.id } })).toBe(2);

    // Rol o'zgarsa (fan o'qituvchisidan navbatchiga) — barcha faol yuklama tugaydi.
    expect((await schoolReq(t, w.director, 'PUT', `/staff/${created.id}`, { ...body([]), role: 'DUTY', position: 'Navbatchi' })).statusCode).toBe(200);
    expect(await active()).toEqual([]);
  });
});
