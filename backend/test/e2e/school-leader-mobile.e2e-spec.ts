// TZ U52: «Rahbar» rejimi — direktor / admin / zavuch telefonda butun maktabni tor ruxsatlar to'plami bilan ko'radi (ilovada 2FA yo'q,
// egasi qarori 2026-12-11: rahbar roli bilan ochilgan har qanday telefon sessiyasi). Rahbar yo'llari (`access: 'leader'`)
// o'qituvchi telefoniga yopiq — rol ruxsati bo'lsa ham; server har so'rovda tekshiradi. Sezgir amallar (U62) qurilma kaliti bilan imzolangan qayta tasdiqsiz o'tmaydi. Kutilgan natija mustaqil
// oracle'dan (TZ U52–U62 jadvali), servis kodi emas.

import { MOBILE_ROUTES } from '../../src/school/auth/mobile-routes';
import { SchoolPermission } from '../../src/school/auth/permissions';
import { resetDb } from './db';
import { at, DAY, mobileSessionFor, seedWorld, Session, setNow, staffSession, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createSchool } from './school-fixtures';
import { probeVerificationId, RECEIPT_BYTES, seedEscalatedThread, seedVerification, stubReceiptObject } from './school-leader-fixtures';
import { Device, newDevice, stepUpHeader } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

/** Oracle (TZ U52, U54, U60): telefonda rahbarga hech qachon berilmaydi / albatta beriladi. */
const NEVER_ON_LEADER_PHONE: readonly SchoolPermission[] = ['settings.manage', 'care.aggregate', 'demo.reset'];
/** Dars jadvali, dars yuklamasi va o'rinbosarlar — har uchala rahbar telefonida (egasi qarori 2026-12-13). */
const TIMETABLE_PHONE: readonly SchoolPermission[] = ['classes.view', 'timetable.manage', 'teaching.manage'];
const DIRECTOR_PHONE: readonly SchoolPermission[] = ['dashboard.view', 'attendance.view', 'schoolMode.emergency', 'staff.manage', 'payments.manage', 'audit.view', ...TIMETABLE_PHONE];
const ADMIN_PHONE: readonly SchoolPermission[] = ['dashboard.view', 'attendance.view', 'attendance.mark', 'schoolMode.emergency', 'payments.view', 'audit.view', ...TIMETABLE_PHONE];
const ADMIN_NEVER: readonly SchoolPermission[] = ['payments.manage', 'staff.manage'];
/** Zavuch (TZ: o'quv ishlari) telefonda — aniq to'plam: jadval + butun maktabni ko'rish; to'lov, audit, favqulodda, e'lon yuborish — yo'q. */
const ZAVUCH_PHONE: readonly SchoolPermission[] = [
  'attendance.history',
  'attendance.view',
  'classes.view',
  'dashboard.view',
  'messages.view',
  'reports.view',
  'schoolMode.view',
  'staff.view',
  'students.view',
  'teaching.manage',
  'timetable.manage',
];

type Req = { method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; url: string; payload?: object };
type Leader = 'director' | 'admin' | 'zavuch';
interface LeaderProbe {
  /** `MOBILE_ROUTES` dagi yozuv — har bir rahbar yo'li shu ro'yxatda bo'lishi shart. */
  route: string;
  /** Ruxsatli rahbarlar (TZ bo'yicha); qolgani — 403. Standart — direktor va admin. */
  allowed?: readonly Leader[];
  /** Muvaffaqiyatli javob kodi (standart 200). */
  status?: number;
  /** Qayta tasdiq imzosi bilan yuboriladi (TZ U62; `MOBILE_ROUTES[].stepUp`). */
  stepUp?: true;
  request: (w: World, prepared?: unknown) => Req;
  /** Rahbarga ruxsat berilganda javobni tekshirish (butun maktab ko'rinishi). */
  verify: (w: World, body: unknown) => void;
  /** Proba oldidan kerakli ma'lumot (masalan, ochiq chek, karta); har yuborishdan oldin chaqiriladi, natijasi `request` ga. */
  prepare?: (t: TestApp, w: World) => Promise<unknown>;
  /** Javob JSON emas (rasm oqimi): `verify` ga matn sifatida beriladi. */
  raw?: boolean;
}

/** 8-B dagi Bek'ka faol karta (bloklash probasi uchun). */
async function bekCard(t: TestApp, w: World): Promise<string> {
  const card = await t.prisma.schoolCard.create({ data: { schoolId: w.schoolId, studentId: w.bek, uid: '04A1B2C3D4E5F6', kind: 'UID', number: '1000000001' } });
  return card.id;
}

/** 7-A dagi Vali'ga hozir faol School Mode istisnosi (direktor bergan) — ro'yxat va bekor qilish probasi uchun. */
async function valiException(t: TestApp, w: World): Promise<string> {
  const now = Date.now();
  const exception = await t.prisma.schoolModeException.create({
    data: {
      schoolId: w.schoolId,
      studentId: w.vali,
      classId: w.classA,
      from: new Date(now - 3_600_000),
      until: new Date(now + 3_600_000),
      reason: 'Shifokor qabuli',
      byStaffId: w.director.staffId,
    },
  });
  return exception.id;
}

/** Faol (yaqin) va to'xtatilgan eslatma: telefonda faqat faoli ko'rinadi. */
async function seedReminders(t: TestApp, w: World): Promise<void> {
  const audience = { kind: 'SCHOOL', classIds: [], guardianIds: [], includeStudents: false };
  const base = { schoolId: w.schoolId, kind: 'MEETING', body: 'x', audience, byStaffId: w.director.staffId };
  await t.prisma.schoolReminder.deleteMany();
  await t.prisma.schoolReminder.create({ data: { ...base, title: 'Majlis', sendAt: new Date(Date.now() + 86_400_000) } });
  await t.prisma.schoolReminder.create({ data: { ...base, title: 'Pauzada', sendAt: new Date(Date.now() + 86_400_000), active: false } });
}

/** 8-B jadvalida seshanba (DAY) 1- va 2-darslar bor; 1-dars id'si (o'qituvchi probasi uchun). */
async function classBLessons(t: TestApp, w: World): Promise<string> {
  const lesson = (periodNo: number) =>
    t.prisma.schoolTimetableLesson.upsert({
      where: { classId_weekday_periodNo: { classId: w.classB, weekday: 2, periodNo } },
      create: { schoolId: w.schoolId, classId: w.classB, weekday: 2, periodNo, subject: 'math' },
      update: {},
    });
  const [first] = await Promise.all([lesson(1), lesson(2)]);
  return first.id;
}

/** 8-B, bugun 2-dars — sinf rahbari o'rinbosar (ro'yxat va o'chirish probasi uchun); 1-dars bo'sh (yaratish probasi uchun). */
async function classBSubstitution(t: TestApp, w: World): Promise<string> {
  await classBLessons(t, w);
  await t.prisma.schoolSubstitution.deleteMany({ where: { classId: w.classB, date: DAY, periodNo: 1 } });
  const row = await t.prisma.schoolSubstitution.upsert({
    where: { classId_date_periodNo: { classId: w.classB, date: DAY, periodNo: 2 } },
    create: { schoolId: w.schoolId, classId: w.classB, date: DAY, periodNo: 2, staffId: w.homeroom.staffId },
    update: {},
  });
  return row.id;
}

const ALL_LEADERS: readonly Leader[] = ['director', 'admin', 'zavuch'];

const LEADER_PROBES: LeaderProbe[] = [
  {
    route: 'GET /api/school/school-mode/overview',
    allowed: ALL_LEADERS,
    request: () => ({ method: 'GET', url: '/school-mode/overview' }),
    verify: (w, body) => {
      const ids = (body as { classes: Array<{ classId: string }> }).classes.map((c) => c.classId).sort();
      expect(ids).toEqual([w.classA, w.classB].sort());
    },
  },
  {
    route: 'GET /api/school/leader/home',
    allowed: ALL_LEADERS,
    request: () => ({ method: 'GET', url: '/leader/home' }),
    // Butun maktab: ikkala sinfning 3 o'quvchisi yig'mada.
    verify: (_w, body) => expect((body as { attendance: { counts: { total: number } } }).attendance.counts.total).toBe(3),
  },
  {
    route: 'GET /api/school/leader/attendance',
    allowed: ALL_LEADERS,
    request: () => ({ method: 'GET', url: '/leader/attendance' }),
    verify: (w, body) => {
      const ids = (body as { classes: Array<{ classId: string }> }).classes.map((c) => c.classId).sort();
      expect(ids).toEqual([w.classA, w.classB].sort());
    },
  },
  {
    route: 'GET /api/school/leader/attendance/students',
    allowed: ALL_LEADERS,
    // 8-B (rahbarlik ham, dars yuklamasi ham yo'q) dagi kelmagan o'quvchi — butun maktab ro'yxatida.
    prepare: (t, w) =>
      t.prisma.schoolAttendance.upsert({
        where: { studentId_date: { studentId: w.bek, date: DAY } },
        create: { schoolId: w.schoolId, date: DAY, studentId: w.bek, classId: w.classB, status: 'ABSENT', source: 'MANUAL' },
        update: { status: 'ABSENT' },
      }),
    request: () => ({ method: 'GET', url: '/leader/attendance/students?status=ABSENT' }),
    verify: (w, body) => expect((body as { items: unknown[] }).items).toEqual([expect.objectContaining({ studentId: w.bek, className: '8-B', parentApp: false })]),
  },
  {
    route: 'GET /api/school/leader/attendance/classes/:id',
    allowed: ALL_LEADERS,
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
    stepUp: true,
    status: 201,
    prepare: (t, w) => seedVerification(t, w),
    request: (w) => ({ method: 'POST', url: `/leader/payments/verifications/${probeVerificationId(w)}/answer`, payload: { text: 'Qabul qilindi', newDate: '2026-11-01' } }),
    verify: (_w, body) => expect(body).toMatchObject({ status: 'ANSWERED', payment: { nextDate: '2026-11-01' } }),
  },
  {
    route: 'POST /api/school/leader/payments/verifications/:id/close',
    allowed: ['director'],
    stepUp: true,
    status: 201,
    prepare: (t, w) => seedVerification(t, w),
    request: (w) => ({ method: 'POST', url: `/leader/payments/verifications/${probeVerificationId(w)}/close` }),
    verify: (_w, body) => expect(body).toMatchObject({ status: 'CLOSED' }),
  },
  // Hisobotlar va audit (U61).
  {
    route: 'GET /api/school/leader/reports',
    allowed: ALL_LEADERS,
    request: () => ({ method: 'GET', url: '/leader/reports?period=MONTH' }),
    verify: (w, body) => {
      expect(body).toMatchObject({ period: 'MONTH', first: '2026-10-01', last: '2026-10-31' });
      expect(body).toHaveProperty('attendanceTrend');
      const classes = (body as { attendance: { byClass: Array<{ classId: string }> } }).attendance.byClass.map((c) => c.classId).sort();
      expect(classes).toEqual([w.classA, w.classB].sort());
    },
  },
  // E'lonlar (U56): sukut bo'yicha tanaffusda (09:00 — 2-dars, rejalashtiriladi); «Shoshilinch» — faqat direktor (alohida e2e).
  {
    route: 'GET /api/school/leader/announcements',
    allowed: ALL_LEADERS,
    request: () => ({ method: 'GET', url: '/leader/announcements' }),
    verify: (_w, body) => expect(body).toMatchObject({ items: expect.any(Array), pagination: expect.objectContaining({ page: 1 }) }),
  },
  {
    route: 'GET /api/school/leader/announcements/reach',
    request: (w) => ({ method: 'GET', url: `/leader/announcements/reach?target=CLASSES&classIds=${w.classA}` }),
    verify: (_w, body) => expect(body).toMatchObject({ target: 'CLASSES', guardians: expect.any(Number), students: expect.any(Number) }),
  },
  {
    route: 'POST /api/school/leader/announcements',
    stepUp: true,
    status: 201,
    request: (w) => ({ method: 'POST', url: '/leader/announcements', payload: { target: 'CLASSES', classIds: [w.classA], title: 'Proba', body: "Proba e'lon" } }),
    verify: (_w, body) => expect(body).toMatchObject({ target: 'CLASSES', audienceNames: ['7-A'] }),
  },
  // Xabarlar (U55): rahbariyatga bildirilgan suhbatlar — faqat direktor.
  {
    route: 'GET /api/school/leader/escalations',
    allowed: ['director'],
    prepare: seedEscalatedThread,
    request: () => ({ method: 'GET', url: '/leader/escalations' }),
    verify: (w, body) => expect(body).toMatchObject({ items: [{ id: `${w.schoolId}-probe-thread`, teacher: { fullName: expect.any(String) } }], counts: { open: 1 } }),
  },
  {
    route: 'GET /api/school/leader/escalations/:id',
    allowed: ['director'],
    prepare: seedEscalatedThread,
    request: (_w, id) => ({ method: 'GET', url: `/leader/escalations/${String(id)}` }),
    verify: (_w, body) => expect(body).toMatchObject({ status: 'OPEN', messages: [{ author: 'PARENT', body: 'Ertaga farzandim kelmaydi', byName: null }] }),
  },
  {
    route: 'POST /api/school/leader/escalations/:id/messages',
    allowed: ['director'],
    status: 201,
    prepare: seedEscalatedThread,
    request: (_w, id) => ({ method: 'POST', url: `/leader/escalations/${String(id)}/messages`, payload: { body: 'Direktor: qabul qilindi' } }),
    verify: (_w, body) => expect((body as { messages: Array<{ byName: string | null }> }).messages.at(-1)!.byName).toEqual(expect.any(String)),
  },
  {
    route: 'POST /api/school/leader/escalations/:id/resolve',
    allowed: ['director'],
    prepare: seedEscalatedThread,
    request: (_w, id) => ({ method: 'POST', url: `/leader/escalations/${String(id)}/resolve` }),
    verify: (_w, body) => expect(body).toMatchObject({ status: 'RESOLVED' }),
  },
  {
    route: 'GET /api/school/leader/audit',
    request: () => ({ method: 'GET', url: '/leader/audit' }),
    verify: (_w, body) => expect(body).toMatchObject({ items: expect.any(Array), pagination: expect.objectContaining({ page: 1 }) }),
  },
  // «Sezgir» filtri (D18) — o'sha yo'l, o'sha ruxsat.
  {
    route: 'GET /api/school/leader/audit',
    request: () => ({ method: 'GET', url: '/leader/audit?sensitive=true&channel=MOBILE' }),
    verify: (_w, body) => expect(body).toMatchObject({ items: expect.any(Array), pagination: expect.objectContaining({ page: 1 }) }),
  },
  {
    route: 'POST /api/school/school-mode/emergency',
    request: () => ({ method: 'POST', url: '/school-mode/emergency', payload: { scope: 'SCHOOL', reason: "Yong'in mashqi" } }),
    verify: (_w, body) => expect(body).toMatchObject({ active: true, scope: 'SCHOOL' }),
  },
  {
    route: 'POST /api/school/school-mode/emergency/off',
    stepUp: true,
    request: () => ({ method: 'POST', url: '/school-mode/emergency/off' }),
    verify: (_w, body) => expect(body).toMatchObject({ active: false }),
  },
  // «Istisnolar · N» — butun maktab; bekor qilish qayta tasdiq bilan (U62).
  {
    route: 'GET /api/school/school-mode/exceptions',
    allowed: ALL_LEADERS,
    prepare: valiException,
    request: () => ({ method: 'GET', url: '/school-mode/exceptions' }),
    verify: (w, body) => {
      const { items, counts } = body as { items: Array<Record<string, unknown>>; counts: { ACTIVE: number } };
      expect(counts.ACTIVE).toBeGreaterThanOrEqual(1);
      expect(items[0]).toMatchObject({ studentId: w.vali, className: '7-A', reason: 'Shifokor qabuli', status: 'ACTIVE', byName: expect.any(String) });
    },
  },
  {
    route: 'POST /api/school/school-mode/exceptions/:id/revoke',
    stepUp: true,
    prepare: valiException,
    request: (_w, id) => ({ method: 'POST', url: `/school-mode/exceptions/${String(id)}/revoke` }),
    verify: (w, body) => expect(body).toMatchObject({ studentId: w.vali, revokedAt: expect.any(String) }),
  },
  // «Eslatmalar · N faol» — faqat ko'rish, to'xtatilgani ko'rinmaydi.
  {
    route: 'GET /api/school/leader/reminders',
    prepare: seedReminders,
    request: () => ({ method: 'GET', url: '/leader/reminders' }),
    verify: (_w, body) => {
      const { items, pagination } = body as { items: Array<{ title: string }>; pagination: { total: number } };
      expect(items.map((r) => r.title)).toEqual(['Majlis']);
      expect(pagination.total).toBe(1);
    },
  },
  {
    route: 'GET /api/school/leader/students/summary',
    allowed: ALL_LEADERS,
    prepare: bekCard,
    request: () => ({ method: 'GET', url: '/leader/students/summary' }),
    // Butun maktab: 3 o'quvchi, faqat Bek'da faol karta.
    verify: (_w, body) => expect(body).toEqual({ total: 3, withoutCard: 2 }),
  },
  {
    route: 'GET /api/school/leader/students',
    allowed: ALL_LEADERS,
    request: (w) => ({ method: 'GET', url: `/leader/students?classId=${w.classA}` }),
    verify: (w, body) => {
      const { items } = body as { items: Array<Record<string, unknown>> };
      expect(items.map((s) => s.id)).toEqual([w.vali, w.malika]);
      expect(Object.keys(items[0]!).sort()).toEqual(['classId', 'className', 'fullName', 'hasActiveCard', 'id']);
    },
  },
  {
    route: 'GET /api/school/leader/students/:id',
    allowed: ALL_LEADERS,
    prepare: bekCard,
    request: (w) => ({ method: 'GET', url: `/leader/students/${w.bek}` }),
    verify: (w, body) => {
      expect(body).toMatchObject({
        id: w.bek,
        studentCode: expect.any(String),
        classId: w.classB,
        className: '8-B',
        entryToday: null,
        cards: [{ number: '1000000001', status: 'ACTIVE' }],
      });
      expect(JSON.stringify(body)).not.toContain('04A1B2C3D4E5F6');
      expect(Object.keys((body as { cards: object[] }).cards[0]!).sort()).toEqual(['blockedAt', 'blockedReason', 'id', 'number', 'status']);
    },
  },
  {
    route: 'POST /api/school/cards/:id/block',
    stepUp: true,
    prepare: bekCard,
    request: (_w, cardId) => ({ method: 'POST', url: `/cards/${String(cardId)}/block`, payload: { reason: 'LOST' } }),
    verify: (_w, body) => {
      expect(body).toMatchObject({ status: 'LOST' });
      expect(body).not.toHaveProperty('uid');
    },
  },
  // «Xodimlar» (U58) — tartib muhim: bir dunyoda ketma-ket (to'xtatish → qayta faollashtirish → chiqarish → kod).
  {
    route: 'GET /api/school/leader/staff',
    allowed: ALL_LEADERS,
    request: () => ({ method: 'GET', url: '/leader/staff' }),
    verify: (w, body) => {
      const { items, summary } = body as { items: Array<{ id: string }>; summary: { total: number; inAppToday: number } };
      expect(items.map((s) => s.id)).toEqual(expect.arrayContaining([w.teacher.staffId, w.homeroom.staffId, w.duty.staffId]));
      // Rahbarning o'zi hozir telefonda — kamida 1; faqat umumiy son.
      expect(summary.inAppToday).toBeGreaterThanOrEqual(1);
      expect(summary.inAppToday).toBeLessThanOrEqual(summary.total);
    },
  },
  {
    route: 'GET /api/school/leader/staff/:id',
    allowed: ALL_LEADERS,
    request: (w) => ({ method: 'GET', url: `/leader/staff/${w.homeroom.staffId}` }),
    verify: (w, body) => expect(body).toMatchObject({ id: w.homeroom.staffId, homeroomClasses: [{ id: w.classA }] }),
  },
  {
    route: 'POST /api/school/leader/staff',
    allowed: ['director'],
    stepUp: true,
    status: 201,
    request: (w) => ({
      method: 'POST',
      url: '/leader/staff',
      payload: { fullName: 'Probe Ustoz', position: 'O\'qituvchi', phone: '+998 90 222 33 44', role: 'TEACHER', classIds: [w.classB] },
    }),
    verify: (_w, body) => expect(body).toMatchObject({ staff: { role: 'TEACHER' }, activation: { kind: 'FIRST' } }),
  },
  {
    route: 'POST /api/school/leader/staff/:id/suspend',
    allowed: ['director'],
    stepUp: true,
    request: (w) => ({ method: 'POST', url: `/leader/staff/${w.duty.staffId}/suspend`, payload: { reason: 'Probe' } }),
    verify: (_w, body) => expect(body).toMatchObject({ active: false, suspension: { reason: 'Probe' } }),
  },
  {
    route: 'POST /api/school/leader/staff/:id/resume',
    allowed: ['director'],
    stepUp: true,
    request: (w) => ({ method: 'POST', url: `/leader/staff/${w.duty.staffId}/resume`, payload: {} }),
    verify: (_w, body) => expect(body).toMatchObject({ active: true, suspension: null }),
  },
  {
    route: 'POST /api/school/staff/:id/mobile-revoke',
    stepUp: true,
    request: (w) => ({ method: 'POST', url: `/staff/${w.teacher.staffId}/mobile-revoke`, payload: {} }),
    verify: (_w, body) => expect(body).toMatchObject({ revoked: expect.any(Number) }),
  },
  {
    route: 'POST /api/school/staff/:id/app-code',
    // Kod — xodim nomidan ilovaga kirish kaliti: o'g'irlangan token yolg'iz o'zi bera olmaydi.
    stepUp: true,
    status: 201,
    request: (w) => ({ method: 'POST', url: `/staff/${w.teacher.staffId}/app-code`, payload: {} }),
    verify: (w, body) => expect(body).toMatchObject({ staff: { id: w.teacher.staffId } }),
  },
  // Dars jadvali, dars yuklamasi, o'rinbosarlar (2026-12-13) — har uchala rahbar, butun maktab, qayta tasdiqsiz.
  {
    route: 'GET /api/school/classes',
    allowed: ALL_LEADERS,
    request: () => ({ method: 'GET', url: '/classes' }),
    verify: (w, body) => {
      const rows = body as Array<Record<string, unknown>>;
      expect(rows.map((c) => c.id)).toEqual([w.classA, w.classB]);
      expect(Object.keys(rows[0]!).sort()).toEqual(
        ['grade', 'homeroomName', 'homeroomStaffId', 'id', 'letter', 'linkedRate', 'name', 'phoneRate', 'room', 'shiftId', 'shiftName', 'size'],
      );
    },
  },
  {
    route: 'GET /api/school/timetable/classes/:classId',
    allowed: ALL_LEADERS,
    // Rahbarlik ham, dars yuklamasi ham bo'lmagan sinf — rahbar baribir ko'radi.
    prepare: classBLessons,
    request: (w) => ({ method: 'GET', url: `/timetable/classes/${w.classB}` }),
    verify: (w, body) => {
      expect(body).toMatchObject({ classId: w.classB, shift: expect.any(Object), teachers: expect.arrayContaining([expect.objectContaining({ staffId: w.teacher.staffId })]) });
      expect((body as { lessons: Array<{ weekday: number; periodNo: number; subject: string }> }).lessons.map((l) => [l.weekday, l.periodNo, l.subject])).toEqual([
        [2, 1, 'math'],
        [2, 2, 'math'],
      ]);
    },
  },
  {
    route: 'PUT /api/school/timetable/classes/:classId',
    allowed: ALL_LEADERS,
    request: (w) => ({ method: 'PUT', url: `/timetable/classes/${w.classB}`, payload: { lessons: [{ weekday: 2, periodNo: 1, subject: 'math', room: '12' }] } }),
    verify: (w, body) => {
      expect(body).toMatchObject({ classId: w.classB, lessons: [{ weekday: 2, periodNo: 1, subject: 'math', room: '12' }], teachingSync: expect.any(Object) });
      expect((body as { lessons: unknown[] }).lessons).toHaveLength(1);
    },
  },
  {
    route: 'PATCH /api/school/timetable/lessons/:lessonId/teacher',
    allowed: ALL_LEADERS,
    prepare: classBLessons,
    request: (_w, lessonId) => ({ method: 'PATCH', url: `/timetable/lessons/${String(lessonId)}/teacher`, payload: { mode: 'PINNED', staffId: null } }),
    verify: (_w, body) => expect(body).toMatchObject({ teacherPinned: true, teacher: null }),
  },
  {
    route: 'GET /api/school/timetable/substitutions',
    allowed: ALL_LEADERS,
    prepare: classBSubstitution,
    request: () => ({ method: 'GET', url: '/timetable/substitutions' }),
    verify: (w, body) => {
      const { items, staff } = body as { items: unknown[]; staff: Array<{ staffId: string }> };
      expect(items).toEqual([{ id: expect.any(String), classId: w.classB, className: '8-B', date: DAY, periodNo: 2, subject: 'math', staffId: w.homeroom.staffId, staffName: expect.any(String) }]);
      expect(staff.map((s) => s.staffId)).toEqual(expect.arrayContaining([w.teacher.staffId, w.homeroom.staffId]));
    },
  },
  {
    route: 'POST /api/school/timetable/substitutions',
    allowed: ALL_LEADERS,
    status: 201,
    prepare: classBSubstitution,
    request: (w) => ({ method: 'POST', url: '/timetable/substitutions', payload: { classId: w.classB, date: DAY, periodNo: 1, staffId: w.homeroom.staffId } }),
    verify: (w, body) => expect(body).toMatchObject({ classId: w.classB, date: DAY, periodNo: 1, subject: 'math', staffId: w.homeroom.staffId }),
  },
  {
    route: 'DELETE /api/school/timetable/substitutions/:id',
    allowed: ALL_LEADERS,
    prepare: classBSubstitution,
    request: (_w, id) => ({ method: 'DELETE', url: `/timetable/substitutions/${String(id)}` }),
    verify: (_w, body) => expect(body).toEqual({ id: expect.any(String) }),
  },
  {
    route: 'GET /api/school/custom-subjects',
    allowed: ALL_LEADERS,
    prepare: (t, w) =>
      t.prisma.schoolCustomSubject.upsert({
        where: { schoolId_nameKey: { schoolId: w.schoolId, nameKey: 'robototexnika' } },
        create: { schoolId: w.schoolId, name: 'Robototexnika', nameKey: 'robototexnika' },
        update: {},
      }),
    request: () => ({ method: 'GET', url: '/custom-subjects' }),
    verify: (_w, body) => expect(body).toEqual([{ id: expect.any(String), name: 'Robototexnika', inUse: false }]),
  },
];

describe('«Rahbar» rejimi — telefonda direktor, admin va zavuch (TZ U52)', () => {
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
  /** `device` berilsa — qayta tasdiq imzosi bilan (ilova barmoq izi / PIN dan keyin shunday yuboradi). */
  const send = (s: Session, req: Req, device?: Device) =>
    t.app.inject({
      method: req.method,
      url: `/api/school${req.url}`,
      headers: {
        authorization: `Bearer ${s.token}`,
        ...(device && { 'x-step-up': stepUpHeader(device, s.sessionId!, req.method, `/api/school${req.url}`) }),
      },
      ...(req.payload && { payload: req.payload }),
    });
  /** Qurilma kalitli rahbar telefoni. */
  const leaderPhone = async (staffId: string) => {
    const device = newDevice();
    return { device, session: await mobileSessionFor(t, staffId, { devicePublicKey: device.publicKey }) };
  };
  /** Rahbar xodim id'si: zavuch dunyoda yo'q — shu testda yaratiladi (rahbarlik ham, dars yuklamasi ham yo'q). */
  const leaderStaffId = async (who: Leader) =>
    who === 'zavuch' ? (await staffSession(t, w.schoolId, 'ACADEMIC_DEPUTY', 'zavuch')).staffId : w[who].staffId;
  /** Proba: tayyorlash, yuborish (`stepUp` da qurilma imzosi bilan), keyingi proba uchun kartalarni tozalash. */
  const probe = async (s: Session, p: LeaderProbe, device?: Device) => {
    const prepared = await p.prepare?.(t, w);
    const res = await send(s, p.request(w, prepared), p.stepUp && device);
    await t.prisma.schoolCard.deleteMany();
    return res;
  };

  it('direktor va admin telefon sessiyasi (2FA siz) — LEADER qobig\'i va telefondagi tor to\'plam', async () => {
    const director = await me(await mobileSessionFor(t, w.director.staffId));
    expect(director.shells).toEqual(['LEADER']);
    expect(director.classes).toEqual([]);
    for (const p of DIRECTOR_PHONE) expect(director.permissions).toContain(p);
    for (const p of NEVER_ON_LEADER_PHONE) expect(director.permissions).not.toContain(p);
    expect(director.permissions).not.toContain('attendance.mark');

    const admin = await me(await mobileSessionFor(t, w.admin.staffId));
    expect(admin.shells).toEqual(['LEADER']);
    for (const p of ADMIN_PHONE) expect(admin.permissions).toContain(p);
    for (const p of [...NEVER_ON_LEADER_PHONE, ...ADMIN_NEVER]) expect(admin.permissions).not.toContain(p);
  });

  it('zavuch telefon sessiyasi (faqat kod bilan) — LEADER qobig\'i, aniq to\'plam: jadval va butun maktabni ko\'rish', async () => {
    const zavuch = await me(await mobileSessionFor(t, await leaderStaffId('zavuch')));
    expect(zavuch.shells).toEqual(['LEADER']);
    expect(zavuch.classes).toEqual([]);
    expect([...zavuch.permissions].sort()).toEqual([...ZAVUCH_PHONE].sort());
  });

  it('dars ham beradigan direktor — ikkala qobiq (rejim almashtirgich); o\'qituvchi qobig\'i sinflari o\'zgarmaydi', async () => {
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: w.director.staffId, classId: w.classB, subject: 'MATH', startsOn: '2000-01-01' } });
    const director = await mobileSessionFor(t, w.director.staffId);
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

  it('2FA belgisisiz (`mfaAt` yo\'q) direktor sessiyasi ham rahbar — eski 2FA belgisi tekshirilmaydi', async () => {
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: w.director.staffId, classId: w.classB, subject: 'MATH', startsOn: '2000-01-01' } });
    const director = await mobileSessionFor(t, w.director.staffId);
    expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: director.sessionId! } })).mfaAt).toBeNull();
    const view = await me(director);
    expect(view.shells).toEqual(['TEACHER', 'LEADER']);
    expect(view.permissions).toContain('payments.view');
    expect((await schoolReq(t, director, 'GET', `/attendance/classes/${w.classA}/today`)).statusCode).toBe(200);
    expect((await send(director, { method: 'GET', url: '/leader/staff' })).statusCode).toBe(200);
  });

  it('o\'qituvchi va sinf rahbari telefoni rahbar yo\'liga kirmaydi — rol ruxsati bo\'lsa ham', async () => {
    const homeroom = await mobileSessionFor(t, w.homeroom.staffId);
    const teacher = await mobileSessionFor(t, w.teacher.staffId);
    expect((await me(homeroom)).shells).toEqual(['TEACHER']);
    expect((await me(homeroom)).permissions).toContain('schoolMode.view');
    for (const s of [homeroom, teacher]) {
      for (const p of LEADER_PROBES) {
        const res = await probe(s, p);
        expect(`${p.route} ${res.statusCode} ${res.json().code}`).toBe(`${p.route} 403 MOBILE_LEADER_ONLY`);
      }
    }
  });

  it.each(ALL_LEADERS)('har bir rahbar yo\'li — %s: ruxsat TZ bo\'yicha, butun maktab, boshqa maktab ko\'rinmaydi', async (who) => {
    const foreign = await createSchool(t.prisma, 'begona-maktab');
    const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId: foreign.school.id } });
    const foreignClass = await t.prisma.schoolClass.create({ data: { schoolId: foreign.school.id, grade: 9, letter: 'V', name: '9-V', shiftId: shift.id } });
    const { device, session: phone } = await leaderPhone(await leaderStaffId(who));
    for (const p of LEADER_PROBES) {
      const res = await probe(phone, p, device);
      if (!(p.allowed ?? ['director', 'admin']).includes(who)) {
        expect(`${p.route} ${res.statusCode}`).toBe(`${p.route} 403`);
        continue;
      }
      expect(`${p.route} ${res.statusCode} ${res.body.slice(0, 120)}`).toBe(`${p.route} ${p.status ?? 200} ${res.body.slice(0, 120)}`);
      p.verify(w, p.raw ? res.body : res.json());
      expect(res.body).not.toContain(foreignClass.id);
    }
  });

  it('mavjud telefon yo\'llari rahbar to\'plami bo\'yicha butun maktabda: admin istalgan sinfda davomat belgilaydi, direktor — yo\'q (rolida yo\'q)', async () => {
    const admin = await mobileSessionFor(t, w.admin.staffId);
    const director = await mobileSessionFor(t, w.director.staffId);
    const mark = (s: Session) => schoolReq(t, s, 'POST', '/attendance/mark', { studentId: w.bek, status: 'PRESENT' });
    expect((await mark(admin)).statusCode).toBeLessThan(300);
    expect((await mark(director)).statusCode).toBe(403);
    expect((await schoolReq(t, admin, 'GET', `/attendance/classes/${w.classB}/today`)).statusCode).toBe(200);
  });

  it('panel yo\'llari rahbar telefoniga ham yopiq: xodimlar, sozlamalar, to\'lovlar, dars yuklamasi ro\'yxati, maktab fanini qo\'shish — 403 MOBILE_NOT_ALLOWED', async () => {
    const director = await mobileSessionFor(t, w.director.staffId);
    const panelOnly: Req[] = [
      { method: 'GET', url: '/staff' },
      { method: 'POST', url: '/staff', payload: { fullName: 'Yangi Xodim', role: 'TEACHER', position: 'Ustoz', phone: '+998 90 000 00 01' } },
      { method: 'PUT', url: '/info', payload: { primaryHomework: true } },
      { method: 'GET', url: '/settings/notifications' },
      { method: 'GET', url: '/teaching-assignments' },
      { method: 'POST', url: '/custom-subjects', payload: { name: 'Robototexnika' } },
      { method: 'GET', url: '/comms/payments' },
    ];
    for (const req of panelOnly) {
      const res = await send(director, req);
      expect(`${req.method} ${req.url} ${res.statusCode} ${res.json().code}`).toBe(`${req.method} ${req.url} 403 MOBILE_NOT_ALLOWED`);
    }
    expect(await t.prisma.schoolStaff.count({ where: { fullName: 'Yangi Xodim' } })).toBe(0);
    expect(await t.prisma.schoolCustomSubject.count()).toBe(0);
  });

  it('o\'qituvchi admin qilinsa — o\'sha telefon sessiyasi keyingi so\'rovda rahbar (qayta ulanish shart emas)', async () => {
    const phone = await mobileSessionFor(t, w.teacher.staffId);
    expect((await me(phone)).shells).toEqual(['TEACHER']);
    expect((await send(phone, { method: 'GET', url: '/leader/staff' })).json()).toMatchObject({ code: 'MOBILE_LEADER_ONLY' });

    await t.prisma.schoolStaff.update({ where: { id: w.teacher.staffId }, data: { role: 'ADMIN' } });
    expect((await me(phone)).shells).toEqual(['TEACHER', 'LEADER']);
    expect((await send(phone, { method: 'GET', url: '/leader/staff' })).statusCode).toBe(200);
    expect((await t.prisma.schoolStaffSession.findUniqueOrThrow({ where: { id: phone.sessionId! } })).revokedAt).toBeNull();
  });

  it('vakolat o\'zgarsa keyingi so\'rovda qobiq yangilanadi: rahbar o\'qituvchi qilinsa — rahbar rejimi yo\'q', async () => {
    const phone = await mobileSessionFor(t, w.admin.staffId);
    expect((await me(phone)).shells).toEqual(['LEADER']);
    await t.prisma.schoolStaff.update({ where: { id: w.admin.staffId }, data: { role: 'TEACHER' } });
    await t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId: w.admin.staffId, classId: w.classB, subject: 'MATH', startsOn: '2000-01-01' } });
    const view = await me(phone);
    expect(view.shells).toEqual(['TEACHER']);
    expect(view.permissions).not.toContain('payments.view');
    expect((await send(phone, LEADER_PROBES[0]!.request(w))).json()).toMatchObject({ code: 'MOBILE_LEADER_ONLY' });
  });

  it('psixolog telefonda hech qachon (rahbar rejimi ham yo\'q)', async () => {
    const psych = await mobileSessionFor(t, w.psych.staffId);
    expect((await schoolReq(t, psych, 'GET', '/auth/me')).json()).toMatchObject({ code: 'MOBILE_PANEL_ONLY' });
  });

  it("har bir rahbar yo'li rahbar matritsasida (LEADER_PROBES), qayta tasdiqli yo'l — imzo bilan", () => {
    const covered = new Set(LEADER_PROBES.map((p) => p.route));
    expect(MOBILE_ROUTES.filter((r) => r.access === 'leader' && !covered.has(r.route)).map((r) => r.route)).toEqual([]);
    expect([...covered].filter((route) => !MOBILE_ROUTES.some((r) => r.route === route && r.access === 'leader'))).toEqual([]);
    for (const p of LEADER_PROBES) {
      expect(`${p.route} ${p.stepUp === true}`).toBe(`${p.route} ${MOBILE_ROUTES.find((r) => r.route === p.route)!.stepUp === true}`);
    }
  });

  describe('qayta tasdiq — qurilma kaliti bilan imzo (TZ U62)', () => {
    it('karta bloki: imzosiz — STEP_UP_REQUIRED; begona qurilma, boshqa yo\'l, eski vaqt — STEP_UP_INVALID; to\'g\'risi — bloklaydi, jurnalda MOBILE', async () => {
      const { device, session } = await leaderPhone(w.director.staffId);
      const cardId = await bekCard(t, w);
      const path = `/api/school/cards/${cardId}/block`;
      const block = (header?: string, idempotencyKey?: string) =>
        t.app.inject({
          method: 'POST',
          url: path,
          headers: {
            authorization: `Bearer ${session.token}`,
            ...(header && { 'x-step-up': header }),
            ...(idempotencyKey && { 'idempotency-key': idempotencyKey }),
          },
          payload: { reason: 'LOST' },
        });

      expect((await block()).json()).toMatchObject({ statusCode: 403, code: 'STEP_UP_REQUIRED' });
      expect((await block('buzuq.sarlavha')).json().code).toBe('STEP_UP_REQUIRED');
      expect((await block(stepUpHeader(newDevice(), session.sessionId!, 'POST', path))).json().code).toBe('STEP_UP_INVALID');
      expect((await block(stepUpHeader(device, session.sessionId!, 'POST', '/api/school/cards/boshqa/block'))).json().code).toBe('STEP_UP_INVALID');
      const stale = await block(stepUpHeader(device, session.sessionId!, 'POST', path, { timestamp: Date.now() - 10 * 60_000 }));
      expect(stale.json()).toMatchObject({ code: 'STEP_UP_INVALID', serverTime: expect.any(Number) });
      expect((await t.prisma.schoolCard.findUniqueOrThrow({ where: { id: cardId } })).status).toBe('ACTIVE');

      const header = stepUpHeader(device, session.sessionId!, 'POST', path);
      const ok = await block(header, 'idem-block-0001');
      expect(ok.statusCode).toBe(200);
      expect((await t.prisma.schoolCard.findUniqueOrThrow({ where: { id: cardId } })).status).toBe('LOST');
      expect(await t.prisma.schoolAuditLog.findFirst({ where: { action: 'card.block', entityId: cardId }, select: { channel: true } })).toEqual({ channel: 'MOBILE' });
    });

    it('javob yo\'qolsa o\'sha Idempotency-Key bilan qayta — saqlangan javob (barmoq izi qayta so\'ralmaydi); boshqa kalit bilan o\'sha imzo — takror', async () => {
      const { device, session } = await leaderPhone(w.admin.staffId);
      const cardId = await bekCard(t, w);
      const path = `/api/school/cards/${cardId}/block`;
      const header = stepUpHeader(device, session.sessionId!, 'POST', path);
      const block = (idempotencyKey: string, stepUp = header) =>
        t.app.inject({
          method: 'POST',
          url: path,
          headers: { authorization: `Bearer ${session.token}`, 'x-step-up': stepUp, 'idempotency-key': idempotencyKey },
          payload: { reason: 'BLOCKED' },
        });

      expect((await block('idem-block-0001')).statusCode).toBe(200);
      expect((await block('idem-block-0001')).statusCode).toBe(200);
      expect((await block('idem-block-0002')).json().code).toBe('STEP_UP_INVALID');
      // Qayta tasdiq xatosi kalitni band qilmaydi: o'sha kalit bilan yangi imzo o'tadi.
      expect((await block('idem-block-0003', 'buzuq')).json().code).toBe('STEP_UP_REQUIRED');
      expect((await block('idem-block-0003', stepUpHeader(device, session.sessionId!, 'POST', path))).statusCode).toBe(200);
    });

    it('qurilma kalitsiz sessiya, refresh\'da ishlatilgan nonce, query qo\'shilgan yo\'l va bir imzoni parallel ikki marta ishlatish', async () => {
      const cardId = await bekCard(t, w);
      const path = `/api/school/cards/${cardId}/block`;
      const post = (session: Session, header: string, url = path, idempotencyKey?: string) =>
        t.app.inject({
          method: 'POST',
          url,
          headers: { authorization: `Bearer ${session.token}`, 'x-step-up': header, ...(idempotencyKey && { 'idempotency-key': idempotencyKey }) },
          payload: { reason: 'LOST' },
        });

      const keyless = await mobileSessionFor(t, w.director.staffId);
      expect((await post(keyless, stepUpHeader(newDevice(), keyless.sessionId!, 'POST', path))).json().code).toBe('STEP_UP_INVALID');

      const { device, session } = await leaderPhone(w.director.staffId);
      await t.prisma.schoolMobileRefreshNonce.create({ data: { sessionId: session.sessionId!, nonce: 'refresh-nonce-000001' } });
      expect((await post(session, stepUpHeader(device, session.sessionId!, 'POST', path, { nonce: 'refresh-nonce-000001' }))).json().code).toBe('STEP_UP_INVALID');

      // Imzo yo'lga (query'siz) bog'langan: so'rovga query qo'shilsa ham o'sha amal.
      const header = stepUpHeader(device, session.sessionId!, 'POST', path);
      const [a, b] = await Promise.all([post(session, header, `${path}?src=card`, 'idem-par-0001'), post(session, header, path, 'idem-par-0002')]);
      expect([a.statusCode, b.statusCode].sort()).toEqual([200, 403]);
      expect([a, b].find((r) => r.statusCode === 403)!.json().code).toBe('STEP_UP_INVALID');
    });

    it("«Ilovaga ulash» kodi: telefonda imzosiz — STEP_UP_REQUIRED, kod yaratilmaydi; panelda o'zgarishsiz", async () => {
      const { session } = await leaderPhone(w.director.staffId);
      const before = await t.prisma.schoolStaffActivationCode.count();
      const unsigned = await send(session, { method: 'POST', url: `/staff/${w.teacher.staffId}/app-code`, payload: {} });
      expect(unsigned.json()).toMatchObject({ statusCode: 403, code: 'STEP_UP_REQUIRED' });
      expect(await t.prisma.schoolStaffActivationCode.count()).toBe(before);

      expect((await send(w.director, { method: 'POST', url: `/staff/${w.teacher.staffId}/app-code`, payload: {} })).statusCode).toBe(201);
    });

    it("o'quvchi kartasi: arxivdagi va boshqa maktab o'quvchisi — 404; vasiy telefoni bor", async () => {
      const { session } = await leaderPhone(w.admin.staffId);
      const card = await send(session, { method: 'GET', url: `/leader/students/${w.vali}` });
      expect(card.json().guardians).toEqual([expect.objectContaining({ fullName: expect.any(String), relation: expect.any(String), phone: expect.any(String) })]);

      await t.prisma.schoolStudent.update({ where: { id: w.malika }, data: { archived: true, archivedAt: new Date() } });
      expect((await send(session, { method: 'GET', url: `/leader/students/${w.malika}` })).statusCode).toBe(404);
      const foreign = await seedWorld(t, 'begona-maktab');
      expect((await send(session, { method: 'GET', url: `/leader/students/${foreign.vali}` })).statusCode).toBe(404);
    });

    it("o'quvchilar ro'yxati: sinf yoki qidiruv, sahifa; arxiv va boshqa maktab yo'q; telefon va vasiy yo'q", async () => {
      const { session } = await leaderPhone(w.director.staffId);
      await bekCard(t, w);
      const foreign = await seedWorld(t, 'begona-maktab');
      const list = (qs: string) => send(session, { method: 'GET', url: `/leader/students?${qs}` });
      const names = async (qs: string) => ((await list(qs)).json().items as Array<{ fullName: string }>).map((s) => s.fullName);

      expect(await names(`classId=${w.classA}`)).toEqual(['Aliyev Vali', 'Karimova Malika']);
      // Boshqa maktabda ham «Rasulov Bek» bor — faqat o'z maktabi.
      expect((await list('search=rasul')).json().items).toEqual([
        { id: w.bek, fullName: 'Rasulov Bek', classId: w.classB, className: '8-B', hasActiveCard: true },
      ]);
      // Qidiruv natijasi sinf, keyin ism tartibida.
      expect(await names('search=OV')).toEqual(['Karimova Malika', 'Rasulov Bek']);
      expect((await list(`classId=${w.classA}&limit=1&page=2`)).json()).toMatchObject({
        items: [{ fullName: 'Karimova Malika', hasActiveCard: false }],
        pagination: { page: 2, limit: 1, total: 2, totalPages: 2 },
      });

      // Sinfsiz qisqa qidiruv, ortiqcha parametr, katta sahifa — 400; yo'q yoki boshqa maktab sinfi — 404.
      for (const qs of ['', 'search=a', `classId=${w.classA}&phone=1`, 'search=ali&limit=51']) {
        expect((await list(qs)).statusCode).toBe(400);
      }
      for (const id of ['00000000-0000-0000-0000-000000000000', foreign.classA]) {
        expect((await list(`classId=${id}`)).statusCode).toBe(404);
      }

      await t.prisma.schoolStudent.update({ where: { id: w.malika }, data: { archived: true, archivedAt: new Date() } });
      expect(await names(`classId=${w.classA}`)).toEqual(['Aliyev Vali']);
    });

    it('panel (WEB) va qayta tasdiqsiz telefon yo\'llari o\'zgarmagan', async () => {
      const cardId = await bekCard(t, w);
      const web = await schoolReq(t, w.director, 'POST', `/cards/${cardId}/block`, { reason: 'LOST' });
      expect(web.statusCode).toBe(200);
      const { session } = await leaderPhone(w.director.staffId);
      expect((await send(session, { method: 'POST', url: '/school-mode/emergency', payload: { scope: 'SCHOOL', reason: 'Mashq' } })).statusCode).toBe(200);
    });
  });
});
