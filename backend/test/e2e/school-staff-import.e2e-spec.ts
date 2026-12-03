// Xodimlar Excel / CSV importi: dryRun hech narsa yozmaydi, haqiqiy import
// xodim + sinf + sinf rahbarligi + audit, takrorlar va band sinflar sababi bilan.

import { resetDb } from './db';
import { createSchool, createStaff, login, LoggedIn } from './school-fixtures';
import { createClass } from './school-students-fixtures';
import { createTestApp, TestApp } from './test-app';

describe('School staff import', () => {
  let t: TestApp;
  let schoolId: string;
  let class6b: string;
  let class7a: string;
  let director: LoggedIn;

  const call = (who: LoggedIn, payload: unknown) =>
    t.app.inject({
      method: 'POST',
      url: '/api/school/staff/import',
      payload: payload as object,
      headers: { authorization: `Bearer ${who.token}` },
    });

  /** [F.I.Sh., Telefon, Rol, Fan, Sinflar, Lavozim, Email] */
  const ROWS = [
    ['Tosheva Malika Karimovna', '91 234 56 78', 'Sinf rahbari', 'Matematika', '6-B', '', ''],
    ['Nazarova Saida Olimovna', '+998 91 765 43 21', "O'qituvchi", 'Ingliz tili', '6b, 7-A', '', ''],
    ['Xolmatov Bobur', '911112233', 'Navbatchi', '', '', '', ''],
    ['Namuna Qatori', '+998 90 000 00 01', "O'qituvchi", '', '', '', ''],
    ['Takror Telefon', '+998 91 234 56 78', "O'qituvchi", '', '', '', ''],
    ['Yangi Direktor', '919998877', 'Direktor', '', '', '', ''],
    ['Sinfsiz Odam', '919998866', "O'qituvchi", '', '8-Z', '', ''],
  ];

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    schoolId = (await createSchool(t.prisma)).school.id;
    class6b = (await createClass(t.prisma, schoolId, 6, 'B')).id;
    class7a = (await createClass(t.prisma, schoolId, 7, 'A')).id;
    director = await login(t.app, 'direktor');
  });

  afterAll(() => t.close());

  it('dryRun: tayyor va o\'tkaziladigan qatorlar, bazaga hech narsa yozilmaydi', async () => {
    const before = await t.prisma.schoolStaff.count();
    const res = await call(director, { rows: ROWS, dryRun: true });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      dryRun: true,
      created: 0,
      ready: [
        { row: 1, fullName: 'Tosheva Malika Karimovna', role: 'HOMEROOM', classNames: ['6-B'] },
        { row: 2, fullName: 'Nazarova Saida Olimovna', role: 'TEACHER', classNames: ['6-B', '7-A'] },
        { row: 3, fullName: 'Xolmatov Bobur', role: 'DUTY', classNames: [] },
      ],
      skipped: [
        { row: 4, reason: 'example' },
        { row: 5, reason: 'duplicatePhone', value: '+998 91 234 56 78' },
        { row: 6, reason: 'roleNotAllowed', value: 'Direktor' },
        { row: 7, reason: 'class', value: '8-Z' },
      ],
    });
    expect(await t.prisma.schoolStaff.count()).toBe(before);
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'staff.import' } })).toBe(0);
  });

  it('import: xodimlar, sinflar, sinf rahbarligi va audit', async () => {
    const res = await call(director, { rows: ROWS });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ dryRun: false, created: 3 });

    const malika = await t.prisma.schoolStaff.findFirstOrThrow({
      where: { schoolId, fullName: 'Tosheva Malika Karimovna' },
      include: { classes: true },
    });
    expect(malika).toMatchObject({ role: 'HOMEROOM', phone: '+998 91 234 56 78', position: "Matematika o'qituvchisi", active: true });
    expect(malika.classes.map((c) => c.classId)).toEqual([class6b]);
    expect((await t.prisma.schoolClass.findUniqueOrThrow({ where: { id: class6b } })).homeroomStaffId).toBe(malika.id);

    const saida = await t.prisma.schoolStaff.findFirstOrThrow({ where: { schoolId, role: 'TEACHER' }, include: { classes: true } });
    expect(saida.classes.map((c) => c.classId).sort()).toEqual([class6b, class7a].sort());
    expect(saida.position).toBe("Ingliz tili o'qituvchisi");

    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'staff.create' } })).toBe(3);
    const summary = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { action: 'staff.import' } });
    expect(summary.params).toEqual({ created: 3, skipped: 4 });

    // Qayta yuklash: hammasi bazada bor (telefon) — hech kim ikki marta qo'shilmaydi.
    const again = (await call(director, { rows: ROWS.slice(0, 3) })).json();
    expect(again.created).toBe(0);
    expect(again.skipped.map((s: { reason: string }) => s.reason)).toEqual(['exists', 'exists', 'exists']);
  });

  it('bir vaqtdagi ikki import: navbat bilan, hech kim ikki marta qo\'shilmaydi', async () => {
    const before = await t.prisma.schoolStaff.count();
    const [a, b] = await Promise.all([call(director, { rows: ROWS }), call(director, { rows: ROWS })]);
    expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
    expect(a.json().created + b.json().created).toBe(3);
    expect(await t.prisma.schoolStaff.count()).toBe(before + 3);
    expect(await t.prisma.schoolClass.count({ where: { homeroomStaffId: { not: null } } })).toBe(1);
  });

  it('band sinf rahbarligi tortib olinmaydi', async () => {
    const homeroom = await createStaff(t.prisma, schoolId, 'HOMEROOM', 'rahbar', [class6b]);
    await t.prisma.schoolClass.update({ where: { id: class6b }, data: { homeroomStaffId: homeroom.id } });
    const res = (await call(director, { rows: [ROWS[0]] })).json();
    expect(res).toMatchObject({ created: 0, skipped: [{ row: 1, reason: 'homeroomTaken', value: '6-B' }] });
    expect((await t.prisma.schoolClass.findUniqueOrThrow({ where: { id: class6b } })).homeroomStaffId).toBe(homeroom.id);
  });

  it('ruxsat va kirish tekshiruvi', async () => {
    await createStaff(t.prisma, schoolId, 'DUTY', 'navbatchi');
    const duty = await login(t.app, 'navbatchi');
    expect((await call(duty, { rows: [ROWS[0]] })).statusCode).toBe(403);
    expect((await call(director, { rows: [] })).statusCode).toBe(400);
    expect((await call(director, { rows: [['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']] })).statusCode).toBe(400);
  });
});
