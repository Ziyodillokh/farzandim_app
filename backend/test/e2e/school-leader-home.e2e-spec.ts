// «Rahbar» telefonida «Maktab» bosh sahifasi va davomat (TZ R3: U53, U54) + rahbar lentasi.
// - bosh sahifa: bugungi davomat yig'masi va «Diqqat» — eng muhim 3 ta ish (favqulodda rejim, javobsiz erta ketish,
//   ochiq ziddiyatlar, kechikkan yo'qlama), matnsiz — kind / count / id'lar; bo'sh — «Hammasi joyida»;
// - davomat: sinflar foiz bo'yicha (eng pasti tepada, yo'qlama kechikkani — eng tepada), sinf ichida kim yo'q, nima
//   uchun va vasiy telefoni; direktor belgilamaydi;
// - lenta: rahbar telefonida butun maktab, lekin panelga xos (psixologik, g'amxo'rlik, xavfsizlik signali) turlarsiz.

import { resetDb } from './db';
import { addStudent, at, DAY, mobileSessionFor, seedWorld, Session, setNow, staffCall, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

describe('«Rahbar»: «Maktab» bosh sahifasi va davomat (R3)', () => {
  let t: TestApp;
  let w: World;
  let director: Session;
  let admin: Session;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    setNow(t, at(DAY, '09:00'));
    director = await mobileSessionFor(t, w.director.staffId, { mfa: true });
    admin = await mobileSessionFor(t, w.admin.staffId, { mfa: true });
  });

  afterAll(() => t.close());

  const get = async (s: Session, url: string) => {
    const res = await schoolReq(t, s, 'GET', url);
    expect(res.statusCode).toBe(200);
    return res.json();
  };
  const mark = (s: Session, studentId: string, status: string) => staffCall(t, s, 'POST', '/mark', { studentId, status });

  describe('bosh sahifa (U53)', () => {
    it('hammasi joyida: davomat yig\'masi, «Diqqat» bo\'sh, generatedAt', async () => {
      setNow(t, at(DAY, '08:30'));
      await mark(w.admin, w.vali, 'PRESENT');
      const home = await get(director, '/leader/home');
      expect(home).toMatchObject({ date: DAY, schoolDay: true, attention: [] });
      expect(home.attendance).toMatchObject({ arrived: 1, decided: 1, rate: 100, counts: { present: 1, pending: 2, total: 3 } });
      expect(Date.parse(home.generatedAt)).not.toBeNaN();
    });

    it('«Diqqat»: ustuvorlik tartibida eng muhim 3 ta, id\'lar bilan, matnsiz', async () => {
      // Kechikkan yo'qlama: 1-dars (08:00–08:45) tugagan, 8-B da bugun bitta ham yozuv yo'q; 7-A da bor.
      await mark(w.admin, w.vali, 'PRESENT');
      // Ochiq ziddiyat (7-A).
      const conflict = await t.prisma.schoolAttendanceConflict.create({
        data: { schoolId: w.schoolId, studentId: w.vali, classId: w.classA, date: DAY, kind: 'STEPPED_OUT', at: at(DAY, '08:50'), time: '08:50' },
      });
      // Javobsiz erta ketish (7-A, bugun) va kechagi — hisoblanmaydi.
      const exit = await t.prisma.schoolEarlyExit.create({
        data: { schoolId: w.schoolId, studentId: w.malika, classId: w.classA, date: DAY, time: '11:30', reason: 'Shifokor', pickupBy: 'Onasi' },
      });
      await t.prisma.schoolEarlyExit.create({
        data: { schoolId: w.schoolId, studentId: w.malika, classId: w.classA, date: '2026-10-19', time: '11:30', reason: 'Kecha', pickupBy: 'Onasi' },
      });

      const home = await get(director, '/leader/home');
      expect(home.attention).toEqual([
        { kind: 'EARLY_EXIT_PENDING', count: 1, ids: [exit.id], classIds: [w.classA] },
        { kind: 'ATTENDANCE_CONFLICT', count: 1, ids: [conflict.id], classIds: [w.classA] },
        { kind: 'ROLLCALL_LATE', count: 1, ids: [w.classB], classIds: [w.classB] },
      ]);
      expect(JSON.stringify(home.attention)).not.toContain('Shifokor');

      // Favqulodda rejim eng muhimi — u qo'shilsa, eng pasti (kechikkan yo'qlama) chiqib ketadi.
      await t.prisma.schoolEmergency.create({
        data: { schoolId: w.schoolId, active: true, reason: 'Mashq', at: at(DAY, '08:58'), until: new Date('2099-01-01T00:00:00Z') },
      });
      const urgent = await get(admin, '/leader/home');
      expect(urgent.attention.map((a: { kind: string }) => a.kind)).toEqual(['EMERGENCY', 'EARLY_EXIT_PENDING', 'ATTENDANCE_CONFLICT']);
      expect(urgent.attention[0]).toEqual({ kind: 'EMERGENCY', count: 1, ids: [], classIds: [] });
    });

    it('id\'lar ko\'pi bilan 20 ta, count — haqiqiy son', async () => {
      await t.prisma.schoolEarlyExit.createMany({
        data: Array.from({ length: 23 }, (_, i) => ({
          schoolId: w.schoolId, studentId: w.malika, classId: w.classA, date: DAY, time: '11:30', reason: `S${i}`, pickupBy: 'Onasi',
        })),
      });
      const [first] = (await get(director, '/leader/home')).attention;
      expect(first).toMatchObject({ kind: 'EARLY_EXIT_PENDING', count: 23, classIds: [w.classA] });
      expect(first.ids).toHaveLength(20);
    });

    it('1-dars tugamaguncha yo\'qlama «kechikkan» emas; dam olish kuni — o\'quv kuni emas, «Diqqat» bo\'sh', async () => {
      setNow(t, at(DAY, '08:40'));
      expect((await get(director, '/leader/home')).attention).toEqual([]);
      setNow(t, at('2026-10-18', '10:00'));
      expect(await get(director, '/leader/home')).toMatchObject({ date: '2026-10-18', schoolDay: false, attention: [] });
    });
  });

  describe('davomat (U54)', () => {
    it('sinflar: kechikkan yo\'qlama tepada, keyin eng past foiz; butun maktab', async () => {
      const c9 = await t.prisma.schoolClass.create({ data: { schoolId: w.schoolId, grade: 9, letter: 'V', name: '9-V', shiftId: w.shiftId } });
      const s1 = await addStudent(t, w.schoolId, c9.id, 'Olimov', 'Sardor');
      const s2 = await addStudent(t, w.schoolId, c9.id, 'Nazarova', 'Dilnoza');
      await mark(w.admin, s1.id, 'PRESENT');
      await mark(w.admin, s2.id, 'PRESENT');
      await mark(w.admin, w.vali, 'PRESENT');
      await mark(w.admin, w.malika, 'ABSENT');

      const body = await get(director, '/leader/attendance');
      expect(body).toMatchObject({ date: DAY });
      expect(body.classes.map((c: { className: string }) => c.className)).toEqual(['8-B', '7-A', '9-V']);
      expect(body.classes[0]).toMatchObject({ classId: w.classB, rollcallLate: true, rate: null, counts: { pending: 1, total: 1 } });
      expect(body.classes[1]).toMatchObject({ rollcallLate: false, rate: 50, counts: { present: 1, absent: 1 } });
      // Kechikkan yo'qlama — sinf darajasida; sinf rahbarining ismi yo'q («Ustoz kafolati»).
      for (const row of body.classes) expect(row).not.toHaveProperty('homeroomName');
      expect(JSON.stringify(body)).not.toContain('HOMEROOM xodim');
      expect(body.classes[2]).toMatchObject({ rate: 100 });
      expect(body.totals).toMatchObject({ present: 3, absent: 1, pending: 1, total: 5 });
    });

    it('sinf ichida: kim yo\'q, nima uchun, vasiy telefoni — kelganlar ro\'yxatda yo\'q', async () => {
      await mark(w.admin, w.vali, 'PRESENT');
      await mark(w.admin, w.malika, 'ABSENT');
      await staffCall(t, w.admin, 'POST', '/mark', { studentId: w.malika, status: 'EXCUSED', reason: 'Kasallik — ma\'lumotnoma' });

      const body = await get(director, `/leader/attendance/classes/${w.classA}`);
      expect(body).toMatchObject({ classId: w.classA, className: '7-A', date: DAY, counts: { present: 1, excused: 1 } });
      expect(body.missing).toEqual([
        {
          studentId: w.malika,
          name: 'Karimova Malika',
          status: 'EXCUSED',
          inAt: null,
          outAt: null,
          reason: 'Kasallik — ma\'lumotnoma',
          guardians: [{ name: 'Karimov Anvar', relation: 'FATHER', phone: '+998 90 765 43 21' }],
          // Malikaning otasi Parvoz Parents'da yo'q — «kelmadi» xabari ketmagan («ilovasiz oila»).
          parentNotifiedAt: null,
          parentApp: false,
        },
      ]);
      expect(body.late).toEqual([]);

      const other = await get(admin, `/leader/attendance/classes/${w.classB}`);
      expect(other.missing).toEqual([expect.objectContaining({ studentId: w.bek, status: null, reason: null, guardians: [] })]);
    });

    it('dam olish kuni sinf ichida ham hech kim «yo\'q» emas (o\'quv kuni emas)', async () => {
      setNow(t, at('2026-10-18', '10:00'));
      const body = await get(director, `/leader/attendance/classes/${w.classA}`);
      expect(body).toMatchObject({ classId: w.classA, date: '2026-10-18', schoolDay: false, missing: [], counts: { total: 0 } });
      setNow(t, at(DAY, '09:00'));
      expect(await get(director, `/leader/attendance/classes/${w.classA}`)).toMatchObject({ schoolDay: true });
    });

    it('direktor telefonda davomat belgilamaydi (rolida yo\'q), admin — istalgan sinfda; boshqa maktab sinfi — 404', async () => {
      const res = await staffCall(t, director, 'POST', '/mark', { studentId: w.bek, status: 'PRESENT' });
      expect(res.statusCode).toBe(403);
      expect((await staffCall(t, admin, 'POST', '/mark', { studentId: w.bek, status: 'PRESENT' })).statusCode).toBe(200);

      const other = await seedWorld(t, 'boshqa-maktab');
      expect((await schoolReq(t, director, 'GET', `/leader/attendance/classes/${other.classA}`)).statusCode).toBe(404);
    });

    it('rahbar yo\'llari o\'qituvchi va sinf rahbari telefoniga yopiq', async () => {
      const homeroomPhone = await mobileSessionFor(t, w.homeroom.staffId);
      for (const url of ['/leader/home', '/leader/attendance', `/leader/attendance/classes/${w.classA}`]) {
        expect((await schoolReq(t, homeroomPhone, 'GET', url)).json()).toMatchObject({ code: 'MOBILE_LEADER_ONLY' });
      }
    });
  });

  describe('rahbar lentasi', () => {
    async function seedStored() {
      const base = { schoolId: w.schoolId, at: at(DAY, '08:40') };
      await t.prisma.schoolStaffNotification.createMany({
        data: [
          { ...base, kind: 'SAFETY_SIGNAL', roles: ['DIRECTOR', 'ADMIN'], classIds: [w.classA], href: '/care' },
          { ...base, kind: 'TEST_COMPLETED', roles: ['DIRECTOR', 'ADMIN'], classIds: [w.classA], params: { count: 3 } },
          { ...base, kind: 'CARE_URGENT', roles: ['DIRECTOR', 'ADMIN'], classIds: [w.classA], params: { className: '7-A' } },
          { ...base, kind: 'TEACHER_DATA_ISSUE', roles: ['DIRECTOR', 'ADMIN'], params: { name: 'Ustoz', className: '7-A', issue: 'X', note: 'Y' } },
          { ...base, kind: 'STUDENT_STEPPED_OUT', roles: ['DIRECTOR', 'ADMIN', 'HOMEROOM'], classIds: [w.classA], params: { studentName: 'Aliyev Vali', className: '7-A', time: '08:40' } },
          { ...base, kind: 'STAFF_DELETION_REQUEST', roles: ['DIRECTOR'], params: { name: 'Sobiq' } },
        ],
      });
    }
    const kinds = (items: Array<{ kind: string }>) => items.map((n) => n.kind).sort();

    it('rahbar telefoni: butun maktab, lekin psixologik / g\'amxo\'rlik / xavfsizlik signali / panel ishlari yo\'q', async () => {
      await seedStored();
      expect(kinds(await get(director, '/notifications/feed'))).toEqual(['STAFF_DELETION_REQUEST', 'STUDENT_STEPPED_OUT']);
      expect(kinds(await get(admin, '/notifications/feed'))).toEqual(['STUDENT_STEPPED_OUT']);
      // Panelda (veb) — hammasi bor: yozuvlar haqiqatan mavjud, telefonda ataylab yo'q.
      expect(kinds(await get(w.director, '/notifications/feed'))).toEqual(
        expect.arrayContaining(['SAFETY_SIGNAL', 'TEST_COMPLETED', 'CARE_URGENT', 'TEACHER_DATA_ISSUE', 'STUDENT_STEPPED_OUT']),
      );
    });

    it('o\'qituvchi va sinf rahbari telefoni o\'zgarmagan: faqat o\'z sinfiga bog\'langanlari', async () => {
      await seedStored();
      const homeroomPhone = await mobileSessionFor(t, w.homeroom.staffId);
      expect(kinds(await get(homeroomPhone, '/notifications/feed'))).toEqual(['STUDENT_STEPPED_OUT']);
    });
  });
});
