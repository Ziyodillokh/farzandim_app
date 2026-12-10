// «Rahbar» davomati — serverdagi bo'shliqlar (dizayn D03–D05):
// - «Maktabda hozir» trendi: bugungi «keldi» ulushi oldingi o'quv kunining XUDDI SHU SOATIDAGI ulushiga nisbatan
//   (yozuv yaratilgan payt va tuzatishlar tarixidan tiklanadi; kechqurungi yakuniy raqam emas);
// - «Kechikdi» / «Kelmadi» — butun maktab bo'yicha bugungi ro'yxat (sinf doirasida, sahifalab);
// - sinf ichida: kechikkanlar (kelgan vaqti bilan), kelmaganlarda ota-onaga xabar ketgan payt va «ilovasiz oila».
// «Ustoz kafolati»: hech qayerda sinf rahbari ismi va yo'qlama vaqti yo'q.

import { resetDb } from './db';
import { addStudent, at, DAY, mobileSessionFor, seedWorld, Session, setNow, staffCall, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

const YESTERDAY = '2026-10-19';

describe('«Rahbar»: davomat trendi va ro\'yxatlari (D03–D05)', () => {
  let t: TestApp;
  let w: World;
  let director: Session;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    setNow(t, at(DAY, '09:00'));
    director = await mobileSessionFor(t, w.director.staffId, { mfa: true });
  });

  afterAll(() => t.close());

  const get = async (url: string, s: Session = director) => {
    const res = await schoolReq(t, s, 'GET', url);
    expect(`${url} ${res.statusCode}`).toBe(`${url} 200`);
    return res.json();
  };
  const mark = (studentId: string, status: string) => staffCall(t, w.admin, 'POST', '/mark', { studentId, status });

  /** Kechagi yozuv — aniq yaratilgan payti va (bo'lsa) keyingi tuzatishi bilan. */
  const pastRecord = (studentId: string, classId: string, status: 'PRESENT' | 'ABSENT' | 'LATE', createdAt: Date, correction?: { at: Date; from: 'ABSENT' | 'PRESENT' }) =>
    t.prisma.schoolAttendance.create({
      data: {
        schoolId: w.schoolId,
        date: YESTERDAY,
        studentId,
        classId,
        status,
        source: 'MANUAL',
        createdAt,
        ...(correction && { corrections: { create: { at: correction.at, byStaffId: w.admin.staffId, from: correction.from, to: status, reason: 'Tuzatish' } } }),
      },
    });

  describe('«Maktabda hozir» trendi (D03)', () => {
    it('kecha xuddi shu soatdagi holat bilan: keyin yaratilgan yozuv va keyingi tuzatish hisobga kirmaydi', async () => {
      // Kecha 09:00 da: Vali keldi, Malika «kelmadi» (10:00 da «keldi» ga tuzatilgan), Bek hali belgilanmagan (09:30).
      await pastRecord(w.vali, w.classA, 'PRESENT', at(YESTERDAY, '08:05'));
      await pastRecord(w.malika, w.classA, 'PRESENT', at(YESTERDAY, '08:50'), { at: at(YESTERDAY, '10:00'), from: 'ABSENT' });
      await pastRecord(w.bek, w.classB, 'PRESENT', at(YESTERDAY, '09:30'));
      // Bugun 09:00: 2 / 3 keldi (66,7%); kecha shu paytda 1 / 2 (50%) → +16,7.
      await mark(w.vali, 'PRESENT');
      await mark(w.malika, 'LATE');
      await mark(w.bek, 'ABSENT');

      const home = await get('/leader/home');
      expect(home.attendance).toMatchObject({ rate: 67, trend: { previousDate: YESTERDAY, delta: 16.7 } });

      // Kechqurun (kechagi hamma yozuv va tuzatish o'tgan) — kechagi 100% bilan: −33,3.
      setNow(t, at(DAY, '18:00'));
      expect((await get('/leader/home')).attendance.trend).toEqual({ previousDate: YESTERDAY, delta: -33.3 });
    });

    it('bugun yoki kecha shu paytgacha hech kim belgilanmagan — trend yo\'q (null)', async () => {
      await pastRecord(w.vali, w.classA, 'PRESENT', at(YESTERDAY, '08:05'));
      expect((await get('/leader/home')).attendance).toMatchObject({ rate: null, trend: null });

      await mark(w.vali, 'PRESENT');
      setNow(t, at(DAY, '08:00'));
      // Kecha 08:00 da hali hech narsa yo'q edi (birinchi yozuv 08:05).
      expect((await get('/leader/home')).attendance).toMatchObject({ rate: 100, trend: null });
    });

    it('oldingi o\'quv kuni — bayram va dam olish o\'tkazib yuboriladi', async () => {
      // 2026-10-19 (dushanba) bayram → oldingisi 2026-10-17 (shanba, smena dushanba–shanba).
      await t.prisma.schoolHoliday.create({ data: { schoolId: w.schoolId, date: YESTERDAY, name: 'Bayram' } });
      await t.prisma.schoolAttendance.create({
        data: { schoolId: w.schoolId, date: '2026-10-17', studentId: w.vali, classId: w.classA, status: 'ABSENT', source: 'MANUAL', createdAt: at('2026-10-17', '08:10') },
      });
      await mark(w.vali, 'PRESENT');
      expect((await get('/leader/home')).attendance.trend).toEqual({ previousDate: '2026-10-17', delta: 100 });
    });
  });

  describe('«Kechikdi» / «Kelmadi» — butun maktab (D04)', () => {
    async function seedDay() {
      await mark(w.vali, 'ABSENT');
      await mark(w.malika, 'LATE');
      await mark(w.bek, 'ABSENT');
      // Valining ota-onasi ilovada — «kelmadi» xabari yetkazilgan (testda FCM yo'q: yetkazilganini qo'lda belgilaymiz).
      await t.prisma.schoolParentNotice.updateMany({ where: { studentId: w.vali, date: DAY, kind: 'ABSENT' }, data: { delivered: true, at: at(DAY, '08:45') } });
    }

    it('kechikkanlar: sinf, ism, kelgan vaqti; kelmaganlar: sinf tartibida, xabar payti va ilovasiz oila', async () => {
      await seedDay();
      const late = await get('/leader/attendance/students?status=LATE');
      expect(late).toMatchObject({ date: DAY, status: 'LATE', pagination: { page: 1, total: 1, totalPages: 1 } });
      expect(late.items).toEqual([
        { studentId: w.malika, name: 'Karimova Malika', classId: w.classA, className: '7-A', status: 'LATE', inAt: '09:00', parentNotifiedAt: null, parentApp: false },
      ]);

      const absent = await get('/leader/attendance/students?status=ABSENT');
      expect(absent.items).toEqual([
        { studentId: w.vali, name: 'Aliyev Vali', classId: w.classA, className: '7-A', status: 'ABSENT', inAt: null, parentNotifiedAt: at(DAY, '08:45').toISOString(), parentApp: true },
        { studentId: w.bek, name: 'Rasulov Bek', classId: w.classB, className: '8-B', status: 'ABSENT', inAt: null, parentNotifiedAt: null, parentApp: false },
      ]);
      expect(JSON.stringify(absent)).not.toContain('xodim');
    });

    it('sahifalash (`pageOf`), yaroqsiz holat — 400, dam olish kuni — bo\'sh ro\'yxat', async () => {
      await seedDay();
      const second = await get('/leader/attendance/students?status=ABSENT&page=2&limit=1');
      expect(second).toMatchObject({ items: [{ studentId: w.bek }], pagination: { page: 2, limit: 1, total: 2, totalPages: 2 } });

      for (const bad of ['', '?status=EXCUSED', '?status=LATE&limit=500', '?status=LATE&extra=1']) {
        expect((await schoolReq(t, director, 'GET', `/leader/attendance/students${bad}`)).statusCode).toBe(400);
      }

      setNow(t, at('2026-10-18', '10:00'));
      expect(await get('/leader/attendance/students?status=ABSENT')).toMatchObject({ date: '2026-10-18', items: [], pagination: { total: 0 } });
    });

    it('arxivdagi o\'quvchi va bugun dars yo\'q sinf ro\'yxatga kirmaydi (sinf hisoblagichlari bilan bir xil)', async () => {
      const shift = await t.prisma.schoolShift.create({ data: { schoolId: w.schoolId, name: 'Shanba', start: '08:00', end: '12:00', weekdays: [6] } });
      const c9 = await t.prisma.schoolClass.create({ data: { schoolId: w.schoolId, grade: 9, letter: 'V', name: '9-V', shiftId: shift.id } });
      const off = await addStudent(t, w.schoolId, c9.id, 'Olimov', 'Sardor');
      await t.prisma.schoolAttendance.create({ data: { schoolId: w.schoolId, date: DAY, studentId: off.id, classId: c9.id, status: 'ABSENT', source: 'MANUAL' } });
      await mark(w.bek, 'ABSENT');
      await t.prisma.schoolStudent.update({ where: { id: w.bek }, data: { archived: true } });
      await mark(w.vali, 'ABSENT');

      const absent = await get('/leader/attendance/students?status=ABSENT');
      expect(absent.items.map((s: { studentId: string }) => s.studentId)).toEqual([w.vali]);
      expect((await get('/leader/attendance')).totals.absent).toBe(1);
    });
  });

  describe('sinf ichida (D05)', () => {
    it('kechikkanlar kelgan vaqti bilan; kelmaganda — ota-onaga xabar payti va ilova bor-yo\'qligi; sinf rahbari ismisiz', async () => {
      await mark(w.vali, 'ABSENT');
      await mark(w.malika, 'LATE');
      await t.prisma.schoolParentNotice.updateMany({ where: { studentId: w.vali, date: DAY, kind: 'ABSENT' }, data: { delivered: true, at: at(DAY, '08:45') } });

      const body = await get(`/leader/attendance/classes/${w.classA}`);
      expect(body.late).toEqual([{ studentId: w.malika, name: 'Karimova Malika', inAt: '09:00' }]);
      expect(body.missing).toEqual([
        expect.objectContaining({ studentId: w.vali, status: 'ABSENT', parentNotifiedAt: at(DAY, '08:45').toISOString(), parentApp: true }),
      ]);
      expect(JSON.stringify(body)).not.toContain('HOMEROOM xodim');
      expect(body).not.toHaveProperty('homeroomName');
    });

    it('yetkazilmagan xabar — «ketdi» emas; boshqa kungi xabar hisobga kirmaydi; dam olish kuni — `late: []`', async () => {
      await mark(w.vali, 'ABSENT');
      // Push yetkazilmadi (FCM xatosi) — yozuv bor, lekin `delivered: false`.
      await t.prisma.schoolParentNotice.updateMany({ where: { studentId: w.vali, date: DAY, kind: 'ABSENT' }, data: { delivered: false } });
      expect(await t.prisma.schoolParentNotice.count({ where: { studentId: w.vali, date: DAY, kind: 'ABSENT' } })).toBe(1);
      await t.prisma.schoolParentNotice.create({
        data: { schoolId: w.schoolId, date: YESTERDAY, studentId: w.vali, guardianId: w.guardianId, kind: 'ABSENT', delivered: true, at: at(YESTERDAY, '08:40') },
      });
      const [row] = (await get(`/leader/attendance/classes/${w.classA}`)).missing;
      expect(row).toMatchObject({ studentId: w.vali, parentNotifiedAt: null, parentApp: true });

      setNow(t, at('2026-10-18', '10:00'));
      expect(await get(`/leader/attendance/classes/${w.classA}`)).toMatchObject({ schoolDay: false, missing: [], late: [] });
    });
  });
});
