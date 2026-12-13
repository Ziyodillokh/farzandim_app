// Xodimning «Hafta» ekrani (`GET /school/me/week?date=`): tanlangan Toshkent haftasining har kuni — o'z darslari
// («Bugun» qoidasi bilan bir xil), o'rinbosarlik faqat o'sha sanada, bayram — nomi bilan va darssiz, yakshanba — faqat
// sinf smenasida bo'lsa. Telefon (har qanday xodim, `self`) va panel.

import { resetDb } from './db';
import { at, DAY, mobileSessionFor, seedWorld, Session, setNow, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createTestApp, TestApp } from './test-app';

interface WeekLesson {
  lessonId: string;
  classId: string;
  className: string;
  subject: string;
  room: string | null;
  periodNo: number;
  start: string;
  end: string;
  substitute?: true;
}

interface Week {
  weekStart: string;
  days: { date: string; weekday: number; holiday: string | null; lessons: WeekLesson[] }[];
}

const lesson = (weekday: number, periodNo: number, subject: string, room?: string) => ({ weekday, periodNo, subject, ...(room && { room }) });
/** DAY (2026-10-20) — seshanba; hafta 2026-10-19 (dushanba) dan. */
const MONDAY = '2026-10-19';
const WEDNESDAY = '2026-10-21';
const CURRENT_WEEK = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24'];

describe('School me/week', () => {
  let t: TestApp;
  let w: World;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    // 8-B: matematika o'qituvchisi (w.teacher). Dushanba 4-dars (12-xona), seshanba 1, 2-dars, chorshanba 1-dars —
    // matematika; seshanba 3-dars — ingliz tili (boshqaniki).
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { subject: 'MATH' } });
    const put = await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classB}`, {
      lessons: [lesson(2, 2, 'math'), lesson(1, 4, 'math', '12'), lesson(2, 1, 'math'), lesson(2, 3, 'english'), lesson(3, 1, 'math')],
    });
    expect(put.statusCode).toBe(200);
    setNow(t, at(DAY, '08:50'));
  });

  afterAll(() => t.close());

  const week = async (s: Session, query = '') => {
    const res = await schoolReq(t, s, 'GET', `/me/week${query}`);
    expect(res.statusCode).toBe(200);
    return res.json() as Week;
  };
  /** Kun → [dars raqami, sinf, fan, o'rinbosarmi]. */
  const summary = (w: Week) =>
    Object.fromEntries(w.days.map((d) => [d.date, d.lessons.map((l) => [l.periodNo, l.className, l.subject, l.substitute ?? false])]));

  it('joriy hafta: dushanbadan shanbagacha (6 kun), har kun o\'z darslari vaqti bilan; boshqaning darsi yo\'q', async () => {
    const view = await week(w.teacher);

    expect(view.weekStart).toBe(MONDAY);
    expect(view.days.map((d) => [d.date, d.weekday, d.holiday])).toEqual(CURRENT_WEEK.map((date, i) => [date, i + 1, null]));
    const byDate = Object.fromEntries(view.days.map((d) => [d.date, d.lessons]));
    expect(byDate[MONDAY]).toEqual([
      { lessonId: expect.any(String), classId: w.classB, className: '8-B', subject: 'math', room: '12', periodNo: 4, start: '10:55', end: '11:40' },
    ]);
    expect(byDate[DAY]!.map((l) => [l.periodNo, l.start, l.end, l.room])).toEqual([
      [1, '08:00', '08:45', null],
      [2, '08:55', '09:40', null],
    ]);
    expect(summary(view)).toEqual({
      '2026-10-19': [[4, '8-B', 'math', false]],
      '2026-10-20': [
        [1, '8-B', 'math', false],
        [2, '8-B', 'math', false],
      ],
      '2026-10-21': [[1, '8-B', 'math', false]],
      '2026-10-22': [],
      '2026-10-23': [],
      '2026-10-24': [],
    });
  });

  it("o'rinbosarlik faqat o'sha sanada: almashtirilgan o'qituvchida o'sha kun dars yo'q, o'rinbosarda — belgi bilan; keyingi hafta — jadval bo'yicha", async () => {
    // 7-A: chorshanba 3-dars — tarix (o'qituvchisi yo'q); 21-oktabr uni w.teacher o'tadi.
    // 8-B: seshanba 2-dars (w.teacher matematikasi) — 20-oktabr sinf rahbari o'tadi.
    expect((await schoolReq(t, w.admin, 'PUT', `/timetable/classes/${w.classA}`, { lessons: [lesson(3, 3, 'history')] })).statusCode).toBe(200);
    const cover = (classId: string, date: string, periodNo: number, staffId: string) =>
      schoolReq(t, w.admin, 'POST', '/timetable/substitutions', { classId, date, periodNo, staffId });
    expect((await cover(w.classB, DAY, 2, w.homeroom.staffId)).statusCode).toBe(201);
    expect((await cover(w.classA, WEDNESDAY, 3, w.teacher.staffId)).statusCode).toBe(201);

    const mine = await week(w.teacher);
    expect(summary(mine)).toMatchObject({
      '2026-10-19': [[4, '8-B', 'math', false]],
      '2026-10-20': [[1, '8-B', 'math', false]],
      '2026-10-21': [
        [1, '8-B', 'math', false],
        [3, '7-A', 'history', true],
      ],
    });
    expect(mine.days[2]!.lessons[1]).toEqual({
      lessonId: expect.any(String),
      classId: w.classA,
      className: '7-A',
      subject: 'history',
      room: null,
      periodNo: 3,
      start: '09:50',
      end: '10:35',
      substitute: true,
    });

    expect(summary(await week(w.homeroom))).toEqual({
      '2026-10-19': [],
      '2026-10-20': [[2, '8-B', 'math', true]],
      '2026-10-21': [],
      '2026-10-22': [],
      '2026-10-23': [],
      '2026-10-24': [],
    });

    // Keyingi hafta — o'rinbosarlar yo'q: jadval bo'yicha.
    const next = await week(w.teacher, '?date=2026-10-27');
    expect(summary(next)).toMatchObject({
      '2026-10-27': [
        [1, '8-B', 'math', false],
        [2, '8-B', 'math', false],
      ],
      '2026-10-28': [[1, '8-B', 'math', false]],
    });
    expect(summary(await week(w.homeroom, '?date=2026-10-27'))['2026-10-27']).toEqual([]);
  });

  it("bayram: nomi bilan, darslar bo'sh; boshqa kunlar o'zgarmaydi", async () => {
    await t.prisma.schoolHoliday.create({ data: { schoolId: w.schoolId, date: WEDNESDAY, name: 'Mustaqillik' } });
    const view = await week(w.teacher);
    expect(view.days[2]).toEqual({ date: WEDNESDAY, weekday: 3, holiday: 'Mustaqillik', lessons: [] });
    expect(view.days.filter((d) => d.holiday !== null)).toHaveLength(1);
    expect(view.days[1]!.lessons).toHaveLength(2);
  });

  it("?date= — o'sha sana haftasi: keyingi hafta, yakshanba (o'z haftasining oxiri), o'tgan hafta", async () => {
    const next = await week(w.teacher, '?date=2026-10-29');
    expect(next.weekStart).toBe('2026-10-26');
    expect(next.days.map((d) => d.date)).toEqual(['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31']);
    expect(next.days.map((d) => d.lessons.length)).toEqual([1, 2, 1, 0, 0, 0]);

    expect((await week(w.teacher, '?date=2026-10-25')).weekStart).toBe(MONDAY);
    expect((await week(w.teacher, '?date=2026-10-12')).weekStart).toBe('2026-10-12');
  });

  it("hafta o'rtasida tugagan dars yuklamasi: tugagan kundan keyin dars u o'qituvchiniki emas", async () => {
    await t.prisma.schoolTeachingAssignment.updateMany({ where: { staffId: w.teacher.staffId }, data: { endsOn: DAY } });
    expect((await week(w.teacher)).days.map((d) => d.lessons.length)).toEqual([1, 2, 0, 0, 0, 0]);
  });

  it('yakshanba — faqat o\'z sinfining smenasida bo\'lsa', async () => {
    // Boshqa smenada yakshanba bor — xodimning sinflariga tegishli emas.
    await t.prisma.schoolShift.create({ data: { schoolId: w.schoolId, name: 'Yakshanbalik', start: '08:00', end: '13:00', weekdays: [1, 2, 3, 4, 5, 6, 7] } });
    expect((await week(w.teacher)).days).toHaveLength(6);

    await t.prisma.schoolShift.update({ where: { id: w.shiftId }, data: { weekdays: [1, 2, 3, 4, 5, 6, 7] } });
    const view = await week(w.teacher);
    expect(view.days).toHaveLength(7);
    expect(view.days[6]).toEqual({ date: '2026-10-25', weekday: 7, holiday: null, lessons: [] });
  });

  it('telefonda (MOBILE) ham — o\'qituvchi va rahbar; darssiz xodimda kunlar bo\'sh', async () => {
    expect(summary(await week(await mobileSessionFor(t, w.teacher.staffId)))).toEqual(summary(await week(w.teacher)));
    const director = await week(await mobileSessionFor(t, w.director.staffId));
    expect(director.days.map((d) => d.lessons)).toEqual([[], [], [], [], [], []]);
  });

  it("noto'g'ri sana — 400", async () => {
    for (const q of ['?date=2026-13-01', '?date=2026-02-30', '?date=bugun', '?date=20261020']) {
      const res = await schoolReq(t, w.teacher, 'GET', `/me/week${q}`);
      expect(`${q} ${res.statusCode}`).toBe(`${q} 400`);
    }
  });
});
