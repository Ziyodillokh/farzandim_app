// Zavuch (ACADEMIC_DEPUTY, egasi qarori 2026-12-13): o'quv ishlari bo'yicha direktor o'rinbosari — dars jadvali, dars
// yuklamasi va o'rinbosarlar bilan ishlaydi, butun maktabni ko'radi; to'lovlar va xodimlarni boshqarish yo'q. Telefonda —
// rahbar (faqat paneldan berilgan kod bilan), jadval yo'llari butun maktabda; o'qituvchi telefoniga bu yo'llar yopiq.
// Kutilgan natija mustaqil oracle'dan (egasi qarori), servis kodi emas.

import { WebTotpPolicy } from '../../src/school/auth/web-totp.policy';
import { resetDb } from './db';
import { at, DAY, mobileSessionFor, seedWorld, Session, sessionFor, setNow, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createStaff, PASSWORD } from './school-fixtures';
import { deviceBody, newDevice } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

describe('Zavuch (ACADEMIC_DEPUTY) — panel va telefon', () => {
  let t: TestApp;
  let w: World;
  let zavuchId: string;
  /** Har testga o'z IP manzili: ulanish limiti (IP bo'yicha) testlar orasida yig'ilmasin. */
  let testNo = 0;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    jest.restoreAllMocks();
    w = await seedWorld(t);
    // Zavuchning rahbarlik sinfi ham, dars yuklamasi ham yo'q — baribir butun maktab.
    zavuchId = (await createStaff(t.prisma, w.schoolId, 'ACADEMIC_DEPUTY', 'zavuch')).id;
    // 8-B: seshanba (DAY) 1- va 2-darslar — matematika.
    const put = await schoolReq(t, w.director, 'PUT', `/timetable/classes/${w.classB}`, {
      lessons: [
        { weekday: 2, periodNo: 1, subject: 'math' },
        { weekday: 2, periodNo: 2, subject: 'math' },
      ],
    });
    expect(put.statusCode).toBe(200);
    setNow(t, at(DAY, '07:30'));
  });

  afterAll(() => t.close());

  const call = (s: Session, method: Method, url: string, payload?: object) => schoolReq(t, s, method, url, payload);

  /** Haqiqiy oqim: direktor panelda kod beradi, zavuch telefoni kod bilan ulanadi. */
  async function zavuchPhone(): Promise<Session> {
    const issued = await call(w.director, 'POST', `/staff/${zavuchId}/app-code`);
    expect(issued.statusCode).toBe(201);
    const res = await t.app.inject({
      method: 'POST',
      url: '/api/school/auth/mobile/activate',
      remoteAddress: `10.30.0.${++testNo}`,
      payload: { code: issued.json().code, device: deviceBody(newDevice()) },
    });
    expect(res.statusCode).toBe(200);
    return { token: res.json().accessToken, staffId: zavuchId };
  }

  it("telefon: kod bilan ulanadi (LEADER qobig'i), parol bilan — 403 LEADER_CODE_ONLY", async () => {
    const phone = await zavuchPhone();
    const me = (await call(phone, 'GET', '/auth/me')).json();
    expect(me).toMatchObject({ staff: { id: zavuchId, role: 'ACADEMIC_DEPUTY' }, shells: ['LEADER'], classes: [] });
    expect(me.permissions).toEqual(expect.arrayContaining(['timetable.manage', 'teaching.manage', 'classes.view']));
    for (const p of ['payments.view', 'payments.manage', 'staff.manage', 'audit.view', 'schoolMode.emergency', 'settings.manage']) {
      expect(me.permissions).not.toContain(p);
    }

    const password = await t.app.inject({
      method: 'POST',
      url: '/api/school/auth/mobile/login',
      payload: { school: 'test-school', username: 'zavuch', password: PASSWORD, device: deviceBody(newDevice()) },
    });
    expect(password.json()).toMatchObject({ statusCode: 403, code: 'LEADER_CODE_ONLY' });
  });

  it("telefon: istalgan sinf jadvalini ko'radi va saqlaydi, darsning o'qituvchisini bog'laydi; sinflar va maktab fanlari ro'yxati", async () => {
    const phone = await zavuchPhone();
    await t.prisma.schoolCustomSubject.create({ data: { schoolId: w.schoolId, name: 'Robototexnika', nameKey: 'robototexnika' } });

    const classes = await call(phone, 'GET', '/classes');
    expect(classes.statusCode).toBe(200);
    expect((classes.json() as Array<{ id: string; name: string }>).map((c) => [c.id, c.name])).toEqual([
      [w.classA, '7-A'],
      [w.classB, '8-B'],
    ]);
    expect((await call(phone, 'GET', '/custom-subjects')).json()).toEqual([{ id: expect.any(String), name: 'Robototexnika', inUse: false }]);

    const view = await call(phone, 'GET', `/timetable/classes/${w.classB}`);
    expect(view.statusCode).toBe(200);
    expect(view.json().lessons.map((l: { periodNo: number }) => l.periodNo)).toEqual([1, 2]);

    // 7-A (zavuchga bog'lanmagan) — butun hafta almashtiriladi.
    const saved = await call(phone, 'PUT', `/timetable/classes/${w.classA}`, {
      lessons: [
        { weekday: 1, periodNo: 1, subject: 'english', room: '21' },
        { weekday: 3, periodNo: 2, subject: 'Robototexnika' },
      ],
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({ classId: w.classA, teachingSync: expect.any(Object) });
    expect(await t.prisma.schoolTimetableLesson.count({ where: { classId: w.classA } })).toBe(2);
    expect(await t.prisma.schoolAuditLog.count({ where: { actorId: zavuchId, channel: 'MOBILE' } })).toBeGreaterThanOrEqual(1);

    const lessonId = view.json().lessons[0].id as string;
    const pinned = await call(phone, 'PATCH', `/timetable/lessons/${lessonId}/teacher`, { mode: 'PINNED', staffId: w.teacher.staffId });
    expect(pinned.statusCode).toBe(200);
    expect(pinned.json()).toMatchObject({ teacherPinned: true, teacher: { staffId: w.teacher.staffId } });
    expect((await call(phone, 'PATCH', `/timetable/lessons/${lessonId}/teacher`, { mode: 'AUTO' })).json()).toMatchObject({ teacherPinned: false });
  });

  it("telefon: o'rinbosar tayinlaydi, ro'yxatda ko'radi va olib tashlaydi (jurnalda MOBILE)", async () => {
    const phone = await zavuchPhone();
    const created = await call(phone, 'POST', '/timetable/substitutions', { classId: w.classB, date: DAY, periodNo: 1, staffId: w.homeroom.staffId });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ classId: w.classB, className: '8-B', date: DAY, periodNo: 1, subject: 'math', staffId: w.homeroom.staffId });

    const list = await call(phone, 'GET', `/timetable/substitutions?classId=${w.classB}`);
    expect(list.statusCode).toBe(200);
    expect(list.json().items).toEqual([expect.objectContaining({ id: created.json().id, periodNo: 1 })]);
    expect(list.json().staff.map((s: { staffId: string }) => s.staffId)).toContain(zavuchId);

    const removed = await call(phone, 'DELETE', `/timetable/substitutions/${created.json().id}`);
    expect(removed.statusCode).toBe(200);
    expect(await t.prisma.schoolSubstitution.count()).toBe(0);
    expect(await t.prisma.schoolAuditLog.findMany({ where: { actorId: zavuchId, action: { startsWith: 'timetable.substitute' } }, select: { action: true, channel: true } })).toEqual(
      expect.arrayContaining([
        { action: 'timetable.substitute', channel: 'MOBILE' },
        { action: 'timetable.substituteRemove', channel: 'MOBILE' },
      ]),
    );
  });

  it("o'qituvchi va sinf rahbari telefoni bu yo'llarga kirmaydi — 403 MOBILE_LEADER_ONLY, hech narsa o'zgarmaydi", async () => {
    const lessonId = (await t.prisma.schoolTimetableLesson.findFirstOrThrow({ where: { classId: w.classB, periodNo: 1 } })).id;
    const sub = await t.prisma.schoolSubstitution.create({ data: { schoolId: w.schoolId, classId: w.classB, date: DAY, periodNo: 2, staffId: w.homeroom.staffId } });
    const requests: Array<[Method, string, object?]> = [
      ['GET', '/classes'],
      ['GET', '/custom-subjects'],
      ['GET', `/timetable/classes/${w.classB}`],
      ['PUT', `/timetable/classes/${w.classB}`, { lessons: [] }],
      ['PATCH', `/timetable/lessons/${lessonId}/teacher`, { mode: 'PINNED', staffId: null }],
      ['GET', '/timetable/substitutions'],
      ['POST', '/timetable/substitutions', { classId: w.classB, date: DAY, periodNo: 1, staffId: w.teacher.staffId }],
      ['DELETE', `/timetable/substitutions/${sub.id}`],
    ];
    for (const staffId of [w.teacher.staffId, w.homeroom.staffId]) {
      const phone = await mobileSessionFor(t, staffId);
      for (const [method, url, payload] of requests) {
        const res = await call(phone, method, url, payload);
        expect(`${method} ${url} ${res.statusCode} ${res.json().code}`).toBe(`${method} ${url} 403 MOBILE_LEADER_ONLY`);
      }
    }
    expect(await t.prisma.schoolTimetableLesson.count({ where: { classId: w.classB } })).toBe(2);
    expect(await t.prisma.schoolTimetableLesson.findUniqueOrThrow({ where: { id: lessonId } })).toMatchObject({ teacherPinned: false });
    expect(await t.prisma.schoolSubstitution.findMany({ select: { id: true } })).toEqual([{ id: sub.id }]);
  });

  it("panel: jadval va dars yuklamasi butun maktabda; xodimlar — faqat ko'rish; to'lovlar, sozlamalar — 403", async () => {
    const web = await sessionFor(t, zavuchId);
    expect((await call(web, 'PUT', `/timetable/classes/${w.classA}`, { lessons: [{ weekday: 1, periodNo: 1, subject: 'math' }] })).statusCode).toBe(200);
    expect((await call(web, 'GET', '/teaching-assignments')).statusCode).toBe(200);
    expect((await call(web, 'GET', '/staff')).statusCode).toBe(200);
    expect((await call(web, 'POST', '/timetable/substitutions', { classId: w.classB, date: DAY, periodNo: 1, staffId: w.teacher.staffId })).statusCode).toBe(201);

    const denied: Array<[Method, string, object?]> = [
      ['GET', '/comms/payments'],
      ['POST', '/staff', { fullName: 'Yangi Xodim', role: 'TEACHER', position: 'Ustoz', phone: '+998 90 000 00 01' }],
      ['PATCH', `/staff/${w.teacher.staffId}/active`, { active: false }],
      ['POST', `/staff/${w.teacher.staffId}/app-code`],
      ['PUT', '/info', { primaryHomework: true }],
    ];
    for (const [method, url, payload] of denied) {
      const res = await call(web, method, url, payload);
      expect(`${method} ${url} ${res.statusCode}`).toBe(`${method} ${url} 403`);
    }
    expect(await t.prisma.schoolStaff.count({ where: { fullName: 'Yangi Xodim' } })).toBe(0);
    expect(await t.prisma.schoolStaff.count({ where: { id: w.teacher.staffId, active: true } })).toBe(1);
  });

  it("panel 2FA siyosati yoqilganda zavuch panelda 2FA siz ishlamaydi (TOTP_SETUP_REQUIRED); telefonga ta'sir qilmaydi", async () => {
    jest.spyOn(t.app.get(WebTotpPolicy), 'enabled').mockReturnValue(true);
    const web = await sessionFor(t, zavuchId);
    expect((await call(web, 'GET', `/timetable/classes/${w.classB}`)).json()).toMatchObject({ statusCode: 403, code: 'TOTP_SETUP_REQUIRED' });
    expect((await call(web, 'GET', '/auth/me')).json()).toMatchObject({ totpSetupRequired: true });
    expect((await call(await mobileSessionFor(t, zavuchId), 'GET', `/timetable/classes/${w.classB}`)).statusCode).toBe(200);
  });
});
