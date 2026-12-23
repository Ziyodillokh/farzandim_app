// Chop etilgan karta raqamlarini tiklash (server ma'lumoti yo'qolgandan keyin): o'quvchi va xodim partiyasi AYNAN
// kartaga bosilgan raqamlar bilan qaytadi; hammasi yoki hech narsa, qatorma-qator sabab, audit faqat son bilan.
// Ismlar — sintetik.

import { verhoeffDigit } from '../../src/school/attendance/card-number';
import { resetDb } from './db';
import { addStudent, seedWorld, Session, staffSession, World } from './school-attendance-fixtures';
import { createSchool } from './school-fixtures';
import { createTestApp, TestApp } from './test-app';

/** 9 xonali tana + Verhoeff nazorat raqami → to'g'ri karta raqami. */
const valid = (body: string) => `${body}${verhoeffDigit(body)}`;
/** Oxirgi raqami buzilgan (Verhoeff har qanday bitta raqam xatosini ushlaydi). */
const broken = (number: string) => `${number.slice(0, 9)}${(Number(number[9]) + 1) % 10}`;
const N = Array.from({ length: 12 }, (_, i) => valid(`3${String(i + 1).padStart(8, '0')}`));

type StudentRow = { studentId: string; number: string };
type StaffRow = { staffId: string; number: string };

describe('Karta raqamlarini tiklash', () => {
  let t: TestApp;
  let w: World;
  let accountant: Session;

  const post = (s: Session, url: string, payload: object) =>
    t.app.inject({ method: 'POST', url: `/api/school${url}`, headers: { authorization: `Bearer ${s.token}` }, payload });
  const restoreStudents = (s: Session, rows: StudentRow[]) => post(s, '/cards/reservations/restore', { rows });
  const restoreStaff = (s: Session, rows: StaffRow[]) => post(s, '/staff-time/reservations/restore', { rows });
  const restoreAudits = () => t.prisma.schoolAuditLog.findMany({ where: { action: 'card.restore' } });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    accountant = await staffSession(t, w.schoolId, 'ACCOUNTANT', 'buxgalter');
  });

  afterAll(() => t.close());

  it("o'quvchi: aynan shu raqamlar, audit faqat son bilan, joyida biriktirish shu raqamni oladi, qayta yuborish o'zgartirmaydi", async () => {
    const res = await restoreStudents(w.director, [
      { studentId: w.vali, number: N[0] },
      { studentId: w.malika, number: `${N[1].slice(0, 5)} ${N[1].slice(5)}` },
    ]);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ created: 2, alreadyRestored: 0 });
    const items = res.json().items as Array<{ id: string; studentId: string; number: string }>;
    expect(Object.fromEntries(items.map((i) => [i.studentId, i.number]))).toEqual({ [w.vali]: N[0], [w.malika]: N[1] });

    const audits = await restoreAudits();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ module: 'STUDENTS', params: { count: 2 } });
    const logged = `${audits[0].summary} ${JSON.stringify(audits[0].params)}`;
    for (const secret of ['Aliyev', 'Vali', 'Karimova', 'Malika', N[0], N[1]]) expect(logged).not.toContain(secret);

    // Operator ikki marta ishga tushirsa — hech narsa o'zgarmaydi, yangi audit yo'q.
    const again = await restoreStudents(w.director, [
      { studentId: w.vali, number: N[0] },
      { studentId: w.malika, number: N[1] },
    ]);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ created: 0, alreadyRestored: 2 });
    expect(await restoreAudits()).toHaveLength(1);

    // Joyida: chop etilgan karta tegiziladi — karta o'sha raqam bilan; keyin ham qayta yuborish xavfsiz.
    const vali = items.find((i) => i.studentId === w.vali)!;
    const bound = await post(w.director, `/cards/reservations/${vali.id}/bind`, { uid: '04:a1:b2:c3:d4:e5:f6' });
    expect(bound.statusCode).toBe(201);
    expect(bound.json()).toMatchObject({ number: N[0], status: 'ACTIVE', studentId: w.vali });
    expect((await restoreStudents(w.director, [{ studentId: w.vali, number: N[0] }])).json()).toMatchObject({ created: 0, alreadyRestored: 1 });
  });

  it("o'quvchi: hammasi yoki hech narsa — Verhoeff, takrorlar, boshqa maktab, arxiv, partiya va karta bor; har qatorga sabab", async () => {
    const other = await createSchool(t.prisma, 'boshqa-maktab');
    const stranger = await addStudent(t, other.school.id, null, 'Sinovov', 'Begona');
    const reserved = await addStudent(t, w.schoolId, w.classA, 'Partiyali', 'Sinov');
    const carded = await addStudent(t, w.schoolId, w.classA, 'Kartali', 'Sinov');
    const fresh = await addStudent(t, w.schoolId, w.classA, 'Yangiyev', 'Sinov');
    const twice = await addStudent(t, w.schoolId, w.classB, 'Ikkiyev', 'Sinov');
    const clean = await addStudent(t, w.schoolId, w.classB, 'Tozayev', 'Sinov');
    await t.prisma.schoolStudent.update({ where: { id: w.bek }, data: { archived: true, archivedAt: new Date() } });
    await t.prisma.schoolCardReservation.create({ data: { schoolId: w.schoolId, studentId: reserved.id, number: N[10] } });
    await t.prisma.schoolCard.create({ data: { schoolId: w.schoolId, studentId: carded.id, uid: '04AABBCCDDEE77', kind: 'UID', number: N[11] } });

    const res = await restoreStudents(w.director, [
      { studentId: w.vali, number: broken(N[0]) },
      { studentId: w.malika, number: N[1] },
      { studentId: fresh.id, number: N[1] },
      { studentId: twice.id, number: N[2] },
      { studentId: twice.id, number: N[3] },
      { studentId: stranger.id, number: N[4] },
      { studentId: w.bek, number: N[5] },
      { studentId: reserved.id, number: N[6] },
      { studentId: carded.id, number: N[7] },
      { studentId: clean.id, number: N[8] },
    ]);

    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: 'CARD_RESTORE_REJECTED' });
    expect(res.json().problems).toEqual([
      { index: 0, code: 'INVALID_NUMBER' },
      { index: 1, code: 'DUPLICATE_NUMBER' },
      { index: 2, code: 'DUPLICATE_NUMBER' },
      { index: 3, code: 'DUPLICATE_OWNER' },
      { index: 4, code: 'DUPLICATE_OWNER' },
      { index: 5, code: 'OWNER_NOT_FOUND' },
      { index: 6, code: 'STUDENT_ARCHIVED' },
      { index: 7, code: 'OWNER_HAS_RESERVATION' },
      { index: 8, code: 'OWNER_HAS_CARD' },
    ]);
    // To'g'ri qator (Tozayev) ham yozilmadi; audit yo'q.
    expect(await t.prisma.schoolCardReservation.findMany({ select: { studentId: true, number: true } })).toEqual([{ studentId: reserved.id, number: N[10] }]);
    expect(await restoreAudits()).toEqual([]);
  });

  it("raqam band: o'quvchi kartasi (bloklangan ham), o'quvchi partiyasi, xodim kartasi, xodim partiyasi — ikkala tomonda rad", async () => {
    await t.prisma.schoolCard.create({
      data: { schoolId: w.schoolId, studentId: w.bek, uid: '04AABBCCDDEE01', kind: 'UID', number: N[0], status: 'BLOCKED' },
    });
    await t.prisma.schoolCardReservation.create({ data: { schoolId: w.schoolId, studentId: w.malika, number: N[1] } });
    await t.prisma.schoolStaffCard.create({ data: { schoolId: w.schoolId, staffId: w.teacher.staffId, uid: '04AABBCCDDEE02', kind: 'UID', number: N[2] } });
    await t.prisma.schoolStaffCardReservation.create({ data: { schoolId: w.schoolId, staffId: w.homeroom.staffId, number: N[3] } });

    for (const number of N.slice(0, 4)) {
      const student = await restoreStudents(w.director, [{ studentId: w.vali, number }]);
      expect(student.statusCode).toBe(409);
      expect(student.json().problems).toEqual([{ index: 0, code: 'NUMBER_TAKEN' }]);
      const staff = await restoreStaff(w.director, [{ staffId: w.duty.staffId, number }]);
      expect(staff.statusCode).toBe(409);
      expect(staff.json().problems).toEqual([{ index: 0, code: 'NUMBER_TAKEN' }]);
    }
    expect(await t.prisma.schoolCardReservation.count()).toBe(1);
    expect(await t.prisma.schoolStaffCardReservation.count()).toBe(1);
  });

  it("xodim: tiklash va audit, joyida biriktirish; faolsizlantirilgan / boshqa maktab xodimi, partiya va karta bor; ruxsat va cheklov", async () => {
    const ok = await restoreStaff(w.director, [
      { staffId: w.teacher.staffId, number: N[0] },
      { staffId: w.duty.staffId, number: N[1] },
    ]);
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ created: 2, alreadyRestored: 0 });
    const items = ok.json().items as Array<{ id: string; staffId: string; number: string }>;
    expect(Object.fromEntries(items.map((i) => [i.staffId, i.number]))).toEqual({ [w.teacher.staffId]: N[0], [w.duty.staffId]: N[1] });
    const audits = await restoreAudits();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ module: 'STAFF', params: { count: 2 } });

    const teacher = items.find((i) => i.staffId === w.teacher.staffId)!;
    const bound = await post(w.director, `/staff-time/reservations/${teacher.id}/bind`, { uid: '04:aa:bb:cc:dd:ee:01' });
    expect(bound.statusCode).toBe(201);
    expect(bound.json()).toMatchObject({ staffId: w.teacher.staffId, number: N[0], status: 'ACTIVE' });

    const other = await createSchool(t.prisma, 'boshqa-maktab');
    await t.prisma.schoolStaff.update({ where: { id: w.psych.staffId }, data: { active: false } });
    const rejected = await restoreStaff(w.director, [
      { staffId: w.psych.staffId, number: N[2] },
      { staffId: other.director.id, number: N[3] },
      { staffId: w.duty.staffId, number: N[4] },
      { staffId: w.teacher.staffId, number: N[5] },
      { staffId: w.homeroom.staffId, number: N[6] },
    ]);
    expect(rejected.statusCode).toBe(409);
    expect(rejected.json().problems).toEqual([
      { index: 0, code: 'STAFF_INACTIVE' },
      { index: 1, code: 'OWNER_NOT_FOUND' },
      { index: 2, code: 'OWNER_HAS_RESERVATION' },
      { index: 3, code: 'OWNER_HAS_CARD' },
    ]);
    expect(await t.prisma.schoolStaffCardReservation.count({ where: { staffId: w.homeroom.staffId } })).toBe(0);

    // Ruxsat — mavjud partiya endpoint'lari bilan bir xil: xodim — `staffTime.manage`, o'quvchi — `students.manage`.
    const homeroomRow = [{ staffId: w.homeroom.staffId, number: N[6] }];
    expect((await restoreStaff(accountant, homeroomRow)).statusCode).toBe(403);
    expect((await restoreStaff(w.teacher, homeroomRow)).statusCode).toBe(403);
    expect((await restoreStudents(w.duty, [{ studentId: w.vali, number: N[6] }])).statusCode).toBe(403);
    expect((await restoreStudents(w.teacher, [{ studentId: w.vali, number: N[6] }])).statusCode).toBe(403);
    // 1–2000 qator.
    expect((await restoreStudents(w.director, [])).statusCode).toBe(400);
    expect((await restoreStaff(w.director, [])).statusCode).toBe(400);
    const tooMany = Array.from({ length: 2001 }, (_, i) => ({ studentId: w.vali, number: String(i + 1) }));
    expect((await restoreStudents(w.director, tooMany)).statusCode).toBe(400);
    expect(await restoreAudits()).toHaveLength(1);

    expect((await restoreStaff(w.admin, homeroomRow)).json()).toMatchObject({ created: 1, alreadyRestored: 0 });
  });
});
