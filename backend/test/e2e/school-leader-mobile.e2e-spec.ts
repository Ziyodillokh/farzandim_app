// TZ U52: «Rahbar» rejimi — direktor / admin telefonda butun maktabni tor ruxsatlar to'plami bilan ko'radi, faqat 2FA bilan
// ochilgan sessiyada. Rahbar yo'llari (`access: 'leader'`) o'qituvchi telefoniga yopiq — rol ruxsati bo'lsa ham; server har
// so'rovda tekshiradi. Kutilgan natija mustaqil oracle'dan (TZ U52–U61 jadvali), servis kodi emas.

import { MOBILE_ROUTES } from '../../src/school/auth/mobile-routes';
import { SchoolPermission } from '../../src/school/auth/permissions';
import { resetDb } from './db';
import { at, DAY, mobileSessionFor, seedWorld, Session, setNow, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createSchool } from './school-fixtures';
import { probeVerificationId, RECEIPT_BYTES, seedVerification, stubReceiptObject } from './school-leader-fixtures';
import { createTestApp, TestApp } from './test-app';

/** Oracle (TZ U52, U54, U60): telefonda rahbarga hech qachon berilmaydi / albatta beriladi. */
const NEVER_ON_LEADER_PHONE: readonly SchoolPermission[] = ['settings.manage', 'timetable.manage', 'teaching.manage', 'care.aggregate', 'demo.reset'];
const DIRECTOR_PHONE: readonly SchoolPermission[] = ['dashboard.view', 'attendance.view', 'schoolMode.emergency', 'staff.manage', 'payments.manage', 'audit.view'];
const ADMIN_PHONE: readonly SchoolPermission[] = ['dashboard.view', 'attendance.view', 'attendance.mark', 'schoolMode.emergency', 'payments.view', 'audit.view'];
const ADMIN_NEVER: readonly SchoolPermission[] = ['payments.manage', 'staff.manage'];

type Req = { method: 'GET' | 'POST' | 'PUT'; url: string; payload?: object };
type Leader = 'director' | 'admin';
interface LeaderProbe {
  /** `MOBILE_ROUTES` dagi yozuv — har bir rahbar yo'li shu ro'yxatda bo'lishi shart. */
  route: string;
  /** Ruxsatli rahbarlar (TZ bo'yicha); qolgani — 403. Standart — ikkalasi. */
  allowed?: readonly Leader[];
  request: (w: World) => Req;
  /** Rahbarga ruxsat berilganda javobni tekshirish (butun maktab ko'rinishi). */
  verify: (w: World, body: unknown) => void;
  /** Proba oldidan kerakli ma'lumot (masalan, ochiq chek); har yuborishdan oldin chaqiriladi. */
  prepare?: (t: TestApp, w: World) => Promise<unknown>;
  /** Javob JSON emas (rasm oqimi): `verify` ga matn sifatida beriladi. */
  raw?: boolean;
}

const LEADER_PROBES: LeaderProbe[] = [
  {
    route: 'GET /api/school/school-mode/overview',
    request: () => ({ method: 'GET', url: '/school-mode/overview' }),
    verify: (w, body) => {
      const ids = (body as { classes: Array<{ classId: string }> }).classes.map((c) => c.classId).sort();
      expect(ids).toEqual([w.classA, w.classB].sort());
    },
  },
  {
    route: 'GET /api/school/leader/home',
    request: () => ({ method: 'GET', url: '/leader/home' }),
    // Butun maktab: ikkala sinfning 3 o'quvchisi yig'mada.
    verify: (_w, body) => expect((body as { attendance: { counts: { total: number } } }).attendance.counts.total).toBe(3),
  },
  {
    route: 'GET /api/school/leader/attendance',
    request: () => ({ method: 'GET', url: '/leader/attendance' }),
    verify: (w, body) => {
      const ids = (body as { classes: Array<{ classId: string }> }).classes.map((c) => c.classId).sort();
      expect(ids).toEqual([w.classA, w.classB].sort());
    },
  },
  {
    route: 'GET /api/school/leader/attendance/classes/:id',
    // Rahbarlik ham, dars yuklamasi ham bo'lmagan sinf — rahbar baribir ko'radi.
    request: (w) => ({ method: 'GET', url: `/leader/attendance/classes/${w.classB}` }),
    verify: (w, body) => expect(body).toMatchObject({ classId: w.classB, className: '8-B' }),
  },
  // To'lovlar (U60) — summa yo'q (TZ 4.5); javob / yopish — faqat direktor.
  {
    route: 'GET /api/school/leader/payments/summary',
    prepare: (t, w) => seedVerification(t, w),
    request: () => ({ method: 'GET', url: '/leader/payments/summary' }),
    verify: (_w, body) => expect(body).toMatchObject({ families: 1, overdue: 1, openVerifications: 1 }),
  },
  {
    route: 'GET /api/school/leader/payments',
    prepare: (t, w) => seedVerification(t, w),
    request: () => ({ method: 'GET', url: '/leader/payments' }),
    verify: (_w, body) => expect((body as { items: Array<{ children: Array<{ className: string }> }> }).items[0]!.children[0]).toMatchObject({ className: '7-A' }),
  },
  {
    route: 'GET /api/school/leader/payments/verifications',
    prepare: (t, w) => seedVerification(t, w),
    request: () => ({ method: 'GET', url: '/leader/payments/verifications' }),
    verify: (w, body) => expect((body as { items: unknown[] }).items).toEqual([expect.objectContaining({ id: probeVerificationId(w), hasReceipt: true })]),
  },
  {
    route: 'GET /api/school/leader/payments/verifications/:id/receipt',
    raw: true,
    prepare: (t, w) => {
      stubReceiptObject(t);
      return seedVerification(t, w);
    },
    request: (w) => ({ method: 'GET', url: `/leader/payments/verifications/${probeVerificationId(w)}/receipt` }),
    verify: (_w, body) => expect(body).toBe(RECEIPT_BYTES.toString()),
  },
  {
    route: 'POST /api/school/leader/payments/verifications/:id/answer',
    allowed: ['director'],
    prepare: (t, w) => seedVerification(t, w),
    request: (w) => ({ method: 'POST', url: `/leader/payments/verifications/${probeVerificationId(w)}/answer`, payload: { text: 'Qabul qilindi', newDate: '2026-11-01' } }),
    verify: (_w, body) => expect(body).toMatchObject({ status: 'ANSWERED', payment: { nextDate: '2026-11-01' } }),
  },
  {
    route: 'POST /api/school/leader/payments/verifications/:id/close',
    allowed: ['director'],
    prepare: (t, w) => seedVerification(t, w),
    request: (w) => ({ method: 'POST', url: `/leader/payments/verifications/${probeVerificationId(w)}/close` }),
    verify: (_w, body) => expect(body).toMatchObject({ status: 'CLOSED' }),
  },
  // Hisobotlar va audit (U61).
  {
    route: 'GET /api/school/leader/reports',
    request: () => ({ method: 'GET', url: '/leader/reports?period=MONTH' }),
    verify: (w, body) => {
      expect(body).toMatchObject({ period: 'MONTH', first: '2026-10-01', last: '2026-10-31' });
      const classes = (body as { attendance: { byClass: Array<{ classId: string }> } }).attendance.byClass.map((c) => c.classId).sort();
      expect(classes).toEqual([w.classA, w.classB].sort());
    },
  },
  {
    route: 'GET /api/school/leader/audit',
    request: () => ({ method: 'GET', url: '/leader/audit' }),
    verify: (_w, body) => expect(body).toMatchObject({ items: expect.any(Array), pagination: expect.objectContaining({ page: 1 }) }),
  },
];

describe('«Rahbar» rejimi — telefonda direktor va admin (TZ U52)', () => {
  let t: TestApp;
  let w: World;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    setNow(t, at(DAY, '09:00'));
  });

  afterAll(() => t.close());

  const me = async (s: Session) => {
    const res = await schoolReq(t, s, 'GET', '/auth/me');
    expect(res.statusCode).toBe(200);
    return res.json() as { scope: string; shells: string[]; permissions: string[]; classes: Array<{ id: string }> };
  };
  const send = (s: Session, req: Req) => schoolReq(t, s, req.method, req.url, req.payload);
  const probe = async (s: Session, p: LeaderProbe) => {
    await p.prepare?.(t, w);
    return send(s, p.request(w));
  };

  it('2FA bilan ochilgan direktor va admin sessiyasi — LEADER qobig\'i va telefondagi tor to\'plam', async () => {
    const director = await me(await mobileSessionFor(t, w.director.staffId, { mfa: true }));
    expect(director.shells).toEqual(['LEADER']);
    expect(director.classes).toEqual([]);
    for (const p of DIRECTOR_PHONE) expect(director.permissions).toContain(p);
    for (const p of NEVER_ON_LEADER_PHONE) expect(director.permissions).not.toContain(p);
    expect(director.permissions).not.toContain('attendance.mark');

    const admin = await me(await mobileSessionFor(t, w.admin.staffId, { mfa: true }));
    expect(admin.shells).toEqual(['LEADER']);
    for (const p of ADMIN_PHONE) expect(admin.permissions).toContain(p);
    for (const p of [...NEVER_ON_LEADER_PHONE, ...ADMIN_NEVER]) expect(admin.permissions).not.toContain(p);
  });

  it('dars ham beradigan direktor — ikkala qobiq (rejim almashtirgich); o\'qituvchi qobig\'i sinflari o\'zgarmaydi', async () => {
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: w.director.staffId, classId: w.classB, subject: 'MATH', startsOn: '2000-01-01' } });
    const director = await mobileSessionFor(t, w.director.staffId, { mfa: true });
    const view = await me(director);
    expect(view.shells).toEqual(['TEACHER', 'LEADER']);
    expect(view.classes.map((c) => c.id)).toEqual([w.classB]);

    // Davomat (U54) — butun maktab; uy ishi (rahbar to'plamida yo'q) — faqat o'z sinfida.
    expect((await schoolReq(t, director, 'GET', `/attendance/classes/${w.classA}/today`)).statusCode).toBe(200);
    const assign = (classId: string) =>
      schoolReq(t, director, 'POST', '/learning/assignments', {
        materialId: 'written',
        title: 'Mashq',
        estimatedMinutes: 30,
        classIds: [classId],
        subjectKey: 'MATH',
        dueDate: '2099-01-01',
      });
    expect((await assign(w.classA)).statusCode).toBe(403);
    expect((await assign(w.classB)).statusCode).toBe(201);
  });

  it('2FA siz sessiya rahbar emas: faqat vakolat (TZ U07), rahbar yo\'li — 403 MOBILE_LEADER_ONLY', async () => {
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: w.director.staffId, classId: w.classB, subject: 'MATH', startsOn: '2000-01-01' } });
    const director = await mobileSessionFor(t, w.director.staffId);
    const view = await me(director);
    expect(view.shells).toEqual(['TEACHER']);
    expect(view.permissions).not.toContain('payments.view');
    expect((await schoolReq(t, director, 'GET', `/attendance/classes/${w.classA}/today`)).statusCode).toBe(403);
    for (const p of LEADER_PROBES) expect((await probe(director, p)).json()).toMatchObject({ code: 'MOBILE_LEADER_ONLY' });
  });

  it('o\'qituvchi va sinf rahbari telefoni rahbar yo\'liga kirmaydi — rol ruxsati bo\'lsa ham', async () => {
    const homeroom = await mobileSessionFor(t, w.homeroom.staffId, { mfa: true });
    const teacher = await mobileSessionFor(t, w.teacher.staffId, { mfa: true });
    expect((await me(homeroom)).shells).toEqual(['TEACHER']);
    expect((await me(homeroom)).permissions).toContain('schoolMode.view');
    for (const s of [homeroom, teacher]) {
      for (const p of LEADER_PROBES) {
        const res = await probe(s, p);
        expect(`${p.route} ${res.statusCode} ${res.json().code}`).toBe(`${p.route} 403 MOBILE_LEADER_ONLY`);
      }
    }
  });

  it.each(['director', 'admin'] as const)('har bir rahbar yo\'li — %s: ruxsat TZ bo\'yicha, butun maktab, boshqa maktab ko\'rinmaydi', async (who) => {
    const foreign = await createSchool(t.prisma, 'begona-maktab');
    const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId: foreign.school.id } });
    const foreignClass = await t.prisma.schoolClass.create({ data: { schoolId: foreign.school.id, grade: 9, letter: 'V', name: '9-V', shiftId: shift.id } });
    const phone = await mobileSessionFor(t, w[who].staffId, { mfa: true });
    for (const p of LEADER_PROBES) {
      const res = await probe(phone, p);
      if (!(p.allowed ?? ['director', 'admin']).includes(who)) {
        expect(`${p.route} ${res.statusCode}`).toBe(`${p.route} 403`);
        continue;
      }
      expect(`${p.route} ${res.statusCode}`).toBe(`${p.route} ${p.request(w).method === 'POST' ? 201 : 200}`);
      p.verify(w, p.raw ? res.body : res.json());
      expect(res.body).not.toContain(foreignClass.id);
    }
  });

  it('mavjud telefon yo\'llari rahbar to\'plami bo\'yicha butun maktabda: admin istalgan sinfda davomat belgilaydi, direktor — yo\'q (rolida yo\'q)', async () => {
    const admin = await mobileSessionFor(t, w.admin.staffId, { mfa: true });
    const director = await mobileSessionFor(t, w.director.staffId, { mfa: true });
    const mark = (s: Session) => schoolReq(t, s, 'POST', '/attendance/mark', { studentId: w.bek, status: 'PRESENT' });
    expect((await mark(admin)).statusCode).toBeLessThan(300);
    expect((await mark(director)).statusCode).toBe(403);
    expect((await schoolReq(t, admin, 'GET', `/attendance/classes/${w.classB}/today`)).statusCode).toBe(200);
  });

  it('panel yo\'llari rahbar telefoniga ham yopiq: xodimlar, sozlamalar, to\'lovlar, jadval — 403 MOBILE_NOT_ALLOWED', async () => {
    const director = await mobileSessionFor(t, w.director.staffId, { mfa: true });
    const panelOnly: Req[] = [
      { method: 'GET', url: '/staff' },
      { method: 'POST', url: '/staff', payload: { fullName: 'Yangi Xodim', role: 'TEACHER', position: 'Ustoz', phone: '+998 90 000 00 01' } },
      { method: 'PUT', url: '/info', payload: { primaryHomework: true } },
      { method: 'GET', url: '/settings/notifications' },
      { method: 'GET', url: `/timetable/classes/${w.classA}` },
      { method: 'GET', url: '/comms/payments' },
    ];
    for (const req of panelOnly) {
      const res = await send(director, req);
      expect(`${req.method} ${req.url} ${res.statusCode} ${res.json().code}`).toBe(`${req.method} ${req.url} 403 MOBILE_NOT_ALLOWED`);
    }
    expect(await t.prisma.schoolStaff.count({ where: { fullName: 'Yangi Xodim' } })).toBe(0);
  });

  it('demo tekshiruvchi (TZ U05) — 2FA siz rahbar; haqiqiy maktabda `storeReviewer` hech narsa bermaydi', async () => {
    await t.prisma.schoolStaff.update({ where: { id: w.admin.staffId }, data: { storeReviewer: true } });
    const phone = await mobileSessionFor(t, w.admin.staffId);
    expect((await me(phone)).shells).toEqual([]);
    expect((await send(phone, LEADER_PROBES[0]!.request(w))).json()).toMatchObject({ code: 'MOBILE_LEADER_ONLY' });

    await t.prisma.school.update({ where: { id: w.schoolId }, data: { isDemo: true } });
    expect((await me(phone)).shells).toEqual(['LEADER']);
    expect((await send(phone, LEADER_PROBES[0]!.request(w))).statusCode).toBe(200);
  });

  it('vakolat o\'zgarsa keyingi so\'rovda qobiq yangilanadi: rahbar o\'qituvchi qilinsa — rahbar rejimi yo\'q', async () => {
    const phone = await mobileSessionFor(t, w.admin.staffId, { mfa: true });
    expect((await me(phone)).shells).toEqual(['LEADER']);
    await t.prisma.schoolStaff.update({ where: { id: w.admin.staffId }, data: { role: 'TEACHER' } });
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: w.admin.staffId, classId: w.classB, subject: 'MATH', startsOn: '2000-01-01' } });
    const view = await me(phone);
    expect(view.shells).toEqual(['TEACHER']);
    expect(view.permissions).not.toContain('payments.view');
    expect((await send(phone, LEADER_PROBES[0]!.request(w))).json()).toMatchObject({ code: 'MOBILE_LEADER_ONLY' });
  });

  it('psixolog telefonda hech qachon (rahbar rejimi ham yo\'q)', async () => {
    const psych = await mobileSessionFor(t, w.psych.staffId, { mfa: true });
    expect((await schoolReq(t, psych, 'GET', '/auth/me')).json()).toMatchObject({ code: 'MOBILE_PANEL_ONLY' });
  });

  it("har bir rahbar yo'li rahbar matritsasida (LEADER_PROBES)", () => {
    const covered = new Set(LEADER_PROBES.map((p) => p.route));
    expect(MOBILE_ROUTES.filter((r) => r.access === 'leader' && !covered.has(r.route)).map((r) => r.route)).toEqual([]);
    expect([...covered].filter((route) => !MOBILE_ROUTES.some((r) => r.route === route && r.access === 'leader'))).toEqual([]);
  });
});
