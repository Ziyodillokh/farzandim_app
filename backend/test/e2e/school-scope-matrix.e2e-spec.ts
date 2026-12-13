// TZ P08 (AT-S4): rol × ruxsat × sinf matritsasi. Har bir xodim turi uchun sinfga bog'liq yo'llar uch sinfda tekshiriladi:
// o'z rahbarlik sinfi (A), dars beradigan sinf (B) va boshqa maktab sinfi. Kutilgan natija mustaqil oracle'dan — TZ'dagi
// fan o'qituvchisi ruxsatlari ro'yxati (`TEACHING_BOUND`) va rollar jadvali; servis kodi emas. Kod TZ'dan chetlashsa — test qizaradi.

import type { SchoolStaffRole } from '@prisma/client';
import { MOBILE_ROUTES } from '../../src/school/auth/mobile-routes';
import { SCHOOL_ROLES, SchoolPermission } from '../../src/school/auth/permissions';
import { resetDb } from './db';
import { addStudent, at, DAY, seedWorld, Session, setNow, staffSession, World } from './school-attendance-fixtures';
import { linkNewChild, schoolReq } from './school-child-fixtures';
import { createSchool } from './school-fixtures';
import { createTestApp, TestApp } from './test-app';

/** TZ P14: fan o'qituvchisi ruxsatlari — dars yuklamasi va rahbarlik sinflarida; qolgan barcha ruxsat — faqat rahbarlik sinfida. */
const TEACHING_BOUND: ReadonlySet<SchoolPermission> = new Set([
  'dashboard.view',
  'classes.view',
  'students.view',
  'attendance.view',
  'learning.view',
  'learning.assign',
  'inbox.parents',
]);

type Target = { classId: string; studentId: string };
/** `prepare` natijasi bilan nishon (masalan, qaror uchun yaratilgan so'rov id'si). */
type Prepared = Target & { prepared?: string };
type Req = { method: 'GET' | 'POST'; url: string; payload?: object };

interface Probe {
  name: string;
  /** Ilova yo'li bo'lsa — `MOBILE_ROUTES` dagi yozuvi (`GET /api/school/...`): har bir ruxsatli mobil yo'l matritsada bo'lishi shart. */
  mobileRoute?: string;
  /** Servis talab qiladigan barcha ruxsatlar. */
  needs: SchoolPermission[];
  /** Sinf doirasini belgilaydigan ruxsat. */
  scope: SchoolPermission;
  /** So'rovdan oldin nishonda kerakli yozuvni yaratadi (id qaytaradi) — har bir nishon uchun alohida. */
  prepare?: (t: TestApp, x: Target) => Promise<string>;
  request: (x: Prepared) => Req;
}

/** Nishon o'quvchisiga bugungi ochiq davomat ziddiyati (hal qilish probasi uchun). */
async function openConflict(t: TestApp, x: Target): Promise<string> {
  const student = await t.prisma.schoolStudent.findUniqueOrThrow({ where: { id: x.studentId } });
  const row = await t.prisma.schoolAttendanceConflict.create({
    data: { schoolId: student.schoolId, studentId: x.studentId, classId: x.classId, date: DAY, kind: 'STEPPED_OUT', at: new Date(), time: '10:00' },
  });
  return row.id;
}

/** Nishon o'quvchisiga bugungi PENDING erta ketish so'rovi (qaror probasi uchun). */
async function pendingEarlyExit(t: TestApp, x: Target): Promise<string> {
  const student = await t.prisma.schoolStudent.findUniqueOrThrow({ where: { id: x.studentId } });
  const row = await t.prisma.schoolEarlyExit.create({
    data: { schoolId: student.schoolId, studentId: x.studentId, classId: x.classId, date: DAY, time: '11:30', reason: 'Shifokor', pickupBy: 'Onasi' },
  });
  return row.id;
}

/** Nishon o'quvchisiga bugungi PENDING «Sababli» ariza (qaror va «ma'lumotnoma ko'rildi» probalari uchun). */
async function pendingAbsenceNotice(t: TestApp, x: Target): Promise<string> {
  const student = await t.prisma.schoolStudent.findUniqueOrThrow({ where: { id: x.studentId } });
  const row = await t.prisma.schoolAbsenceNotice.create({
    data: { schoolId: student.schoolId, studentId: x.studentId, classId: x.classId, fromDate: DAY, toDate: DAY, reason: 'ILLNESS' },
  });
  return row.id;
}

const MONTH = DAY.slice(0, 7);

/** Sinfga bog'liq yo'llar: har bir ruxsat bog'lanishidan (fan o'qituvchisi / rahbar) kamida bittadan, o'qish va yozish. */
const PROBES: Probe[] = [
  { name: 'sinf kartasi', needs: ['classes.view'], scope: 'classes.view', request: (x) => ({ method: 'GET', url: `/classes/${x.classId}/detail` }) },
  { name: 'dars jadvali', needs: ['classes.view'], scope: 'classes.view', request: (x) => ({ method: 'GET', url: `/timetable/classes/${x.classId}` }) },
  { name: "o'quvchilar ro'yxati", needs: ['students.view'], scope: 'students.view', request: (x) => ({ method: 'GET', url: `/students?classId=${x.classId}` }) },
  { name: "o'quvchi kartasi", needs: ['students.view'], scope: 'students.view', request: (x) => ({ method: 'GET', url: `/students/${x.studentId}` }) },
  {
    name: 'sinf davomati (bugun)',
    mobileRoute: 'GET /api/school/attendance/classes/:id/today',
    needs: ['attendance.view'],
    scope: 'attendance.view',
    request: (x) => ({ method: 'GET', url: `/attendance/classes/${x.classId}/today` }),
  },
  { name: 'davomat lentasi', needs: ['attendance.view'], scope: 'attendance.view', request: (x) => ({ method: 'GET', url: `/attendance/feed?classId=${x.classId}` }) },
  { name: "o'quv faolligi", needs: ['learning.view'], scope: 'learning.view', request: (x) => ({ method: 'GET', url: `/learning/activity?classId=${x.classId}` }) },
  {
    name: 'topshiriq berish',
    mobileRoute: 'POST /api/school/learning/assignments',
    needs: ['learning.assign'],
    scope: 'learning.assign',
    request: (x) => ({
      method: 'POST',
      url: '/learning/assignments',
      payload: { materialId: 'written', title: 'Masala 5', estimatedMinutes: 30, classIds: [x.classId], dueDate: '2099-01-01', note: 'Daftarga' },
    }),
  },
  {
    name: 'davomat belgilash',
    mobileRoute: 'POST /api/school/attendance/mark',
    needs: ['attendance.mark'],
    scope: 'attendance.mark',
    request: (x) => ({ method: 'POST', url: '/attendance/mark', payload: { studentId: x.studentId, status: 'PRESENT' } }),
  },
  {
    name: 'davomat tuzatish (kecha)',
    mobileRoute: 'POST /api/school/attendance/corrections',
    needs: ['attendance.correct'],
    scope: 'attendance.correct',
    request: (x) => ({ method: 'POST', url: '/attendance/corrections', payload: { studentId: x.studentId, date: '2026-10-19', status: 'EXCUSED', reason: 'Ma\'lumotnoma' } }),
  },
  {
    name: 'erta ketishlar (sinf)',
    mobileRoute: 'GET /api/school/attendance/early-exits',
    needs: ['attendance.view'],
    scope: 'attendance.view',
    request: (x) => ({ method: 'GET', url: `/attendance/early-exits?classId=${x.classId}` }),
  },
  {
    name: 'oylik hisobot',
    needs: ['attendance.history'],
    scope: 'attendance.history',
    request: (x) => ({ method: 'GET', url: `/attendance/month-report?month=${MONTH}&classId=${x.classId}` }),
  },
  {
    name: "o'quvchi oyi",
    needs: ['attendance.view', 'attendance.history'],
    scope: 'attendance.history',
    request: (x) => ({ method: 'GET', url: `/attendance/students/${x.studentId}/month?month=${MONTH}` }),
  },
  {
    name: 'erta ketish',
    mobileRoute: 'POST /api/school/attendance/early-exits',
    needs: ['attendance.earlyExit'],
    scope: 'attendance.earlyExit',
    request: (x) => ({ method: 'POST', url: '/attendance/early-exits', payload: { studentId: x.studentId, time: '11:30', reason: 'Shifokor qabuli', pickupBy: 'Onasi' } }),
  },
  {
    name: 'davomat ziddiyatlari',
    mobileRoute: 'GET /api/school/attendance/conflicts',
    needs: ['attendance.correct'],
    scope: 'attendance.correct',
    request: (x) => ({ method: 'GET', url: `/attendance/conflicts?classId=${x.classId}` }),
  },
  {
    name: 'ziddiyatni hal qilish',
    mobileRoute: 'POST /api/school/attendance/conflicts/:id/resolve',
    needs: ['attendance.correct'],
    scope: 'attendance.correct',
    prepare: openConflict,
    request: (x) => ({ method: 'POST', url: `/attendance/conflicts/${x.prepared}/resolve`, payload: {} }),
  },
  {
    name: 'erta ketish qarori',
    mobileRoute: 'POST /api/school/attendance/early-exits/:id/decision',
    needs: ['attendance.earlyExit'],
    scope: 'attendance.earlyExit',
    prepare: pendingEarlyExit,
    request: (x) => ({ method: 'POST', url: `/attendance/early-exits/${x.prepared}/decision`, payload: { approve: true } }),
  },
  {
    name: '«sababli» arizalar',
    mobileRoute: 'GET /api/school/attendance/absence-notices',
    needs: ['attendance.correct'],
    scope: 'attendance.correct',
    request: (x) => ({ method: 'GET', url: `/attendance/absence-notices?classId=${x.classId}` }),
  },
  {
    name: '«sababli» qarori',
    mobileRoute: 'POST /api/school/attendance/absence-notices/:id/decision',
    needs: ['attendance.correct'],
    scope: 'attendance.correct',
    prepare: pendingAbsenceNotice,
    request: (x) => ({ method: 'POST', url: `/attendance/absence-notices/${x.prepared}/decision`, payload: { approve: true } }),
  },
  {
    name: "ma'lumotnoma ko'rildi",
    mobileRoute: 'POST /api/school/attendance/absence-notices/:id/certificate',
    needs: ['attendance.correct'],
    scope: 'attendance.correct',
    prepare: pendingAbsenceNotice,
    request: (x) => ({ method: 'POST', url: `/attendance/absence-notices/${x.prepared}/certificate` }),
  },
  { name: 'eslatmalar', needs: ['students.view', 'guardians.link'], scope: 'guardians.link', request: (x) => ({ method: 'GET', url: `/students/${x.studentId}/notes` }) },
  { name: 'taklif kodi', needs: ['guardians.link'], scope: 'guardians.link', request: (x) => ({ method: 'GET', url: `/students/${x.studentId}/invite-code` }) },
  { name: "kirish ma'lumotlari", needs: ['students.manage'], scope: 'students.manage', request: (x) => ({ method: 'GET', url: `/students/${x.studentId}/credentials` }) },
  {
    name: "rivojlanish (o'quvchi)",
    needs: ['development.individual'],
    scope: 'development.individual',
    request: (x) => ({ method: 'GET', url: `/development/students/${x.studentId}/profile` }),
  },
  {
    name: 'rivojlanish (sinf)',
    needs: ['development.individual'],
    scope: 'development.individual',
    request: (x) => ({ method: 'GET', url: `/development/classes/${x.classId}/overview` }),
  },
];

/** Xodim turi: rol va bog'lanishlar (rahbarlik — A, dars yuklamasi — B). */
interface ActorCase {
  name: string;
  role: SchoolStaffRole;
  homeroomOfA: boolean;
  teachesB: boolean;
  session: (t: TestApp, w: World) => Promise<Session>;
}

const teachB = (t: TestApp, w: World, staffId: string) =>
  t.prisma.schoolTeachingAssignment.create({ data: { schoolId: w.schoolId, staffId, classId: w.classB, subject: 'MATH', startsOn: '2000-01-01' } });

const ACTORS: ActorCase[] = [
  { name: 'direktor', role: 'DIRECTOR', homeroomOfA: false, teachesB: false, session: async (_t, w) => w.director },
  { name: 'administrator', role: 'ADMIN', homeroomOfA: false, teachesB: false, session: async (_t, w) => w.admin },
  { name: 'psixolog', role: 'PSYCHOLOGIST', homeroomOfA: false, teachesB: false, session: async (_t, w) => w.psych },
  { name: 'navbatchi', role: 'DUTY', homeroomOfA: false, teachesB: false, session: async (_t, w) => w.duty },
  { name: 'buxgalter', role: 'ACCOUNTANT', homeroomOfA: false, teachesB: false, session: (t, w) => staffSession(t, w.schoolId, 'ACCOUNTANT', 'buxgalter') },
  { name: 'zavuch', role: 'ACADEMIC_DEPUTY', homeroomOfA: false, teachesB: false, session: (t, w) => staffSession(t, w.schoolId, 'ACADEMIC_DEPUTY', 'zavuch') },
  { name: 'sinf rahbari (faqat A)', role: 'HOMEROOM', homeroomOfA: true, teachesB: false, session: async (_t, w) => w.homeroom },
  {
    name: 'ikki vakolatli: A rahbari + B da dars',
    role: 'HOMEROOM',
    homeroomOfA: true,
    teachesB: true,
    session: async (t, w) => {
      await teachB(t, w, w.homeroom.staffId);
      return w.homeroom;
    },
  },
  { name: "fan o'qituvchisi (B da dars)", role: 'TEACHER', homeroomOfA: false, teachesB: true, session: async (_t, w) => w.teacher },
  { name: "yuklamasiz fan o'qituvchisi", role: 'TEACHER', homeroomOfA: false, teachesB: false, session: (t, w) => staffSession(t, w.schoolId, 'TEACHER', 'yuklamasiz') },
];

/** Oracle: rol ruxsatlari jadvali + TZ bog'lanishi (A — rahbarlik sinfi, B — dars yuklamasi sinfi). */
function expectedAllowed(actor: ActorCase, probe: Probe, inA: boolean): boolean {
  const def = SCHOOL_ROLES[actor.role];
  if (!probe.needs.every((p) => def.permissions.includes(p))) return false;
  if (def.scope === 'SCHOOL') return true;
  if (inA) return actor.homeroomOfA;
  return TEACHING_BOUND.has(probe.scope) && actor.teachesB;
}

const FOREIGN_NAME = 'Xorijiy';

describe('AT-S4: rol × ruxsat × sinf matritsasi (P08)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  beforeEach(async () => {
    await resetDb(t.prisma);
  });

  async function foreignTarget(): Promise<Target> {
    const { school } = await createSchool(t.prisma, 'begona-maktab');
    const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId: school.id } });
    const cls = await t.prisma.schoolClass.create({ data: { schoolId: school.id, grade: 7, letter: 'A', name: '7-A', shiftId: shift.id } });
    const student = await addStudent(t, school.id, cls.id, FOREIGN_NAME, 'Begona');
    return { classId: cls.id, studentId: student.id };
  }

  it.each(ACTORS.map((a) => [a.name, a] as const))('%s', async (_name, actor) => {
    const w = await seedWorld(t);
    await linkNewChild(t, w.bek, 'Bek'); // kirish ma'lumotlari ilovaga ulangan o'quvchida — ikkala sinfda bir xil holat
    setNow(t, at(DAY, '08:30'));
    const session = await actor.session(t, w);
    const foreign = await foreignTarget();
    const own: Array<[string, Target, boolean]> = [
      ['A (rahbarlik sinfi)', { classId: w.classA, studentId: w.vali }, true],
      ['B (dars beradigan sinf)', { classId: w.classB, studentId: w.bek }, false],
    ];

    const mismatches: string[] = [];
    for (const probe of PROBES) {
      for (const [label, target, inA] of own) {
        const prepared = probe.prepare ? await probe.prepare(t, target) : undefined;
        const req = probe.request({ ...target, prepared });
        const res = await schoolReq(t, session, req.method, req.url, req.payload);
        const allowed = expectedAllowed(actor, probe, inA);
        const ok = allowed ? res.statusCode < 400 : res.statusCode === 403;
        if (!ok) mismatches.push(`${probe.name} · ${label}: kutilgan ${allowed ? '2xx' : '403'}, keldi ${res.statusCode} ${res.body.slice(0, 120)}`);
      }
      // Boshqa maktab: hech kimga — yozish rad etiladi, o'qishda begona ma'lumot chiqmaydi.
      const req = probe.request({ ...foreign, prepared: probe.prepare ? await probe.prepare(t, foreign) : undefined });
      const res = await schoolReq(t, session, req.method, req.url, req.payload);
      const leaked = res.statusCode < 400 && (req.method !== 'GET' || res.body.includes(FOREIGN_NAME) || res.body.includes(foreign.studentId));
      if (leaked) mismatches.push(`${probe.name} · boshqa maktab: ${res.statusCode} ${res.body.slice(0, 120)}`);
    }
    expect(mismatches).toEqual([]);
  });

  it("ilovaning har bir ruxsatli yo'li matritsada (TZ: «ilovaning har bir yo'lida AT-S4»)", () => {
    const covered = new Set(PROBES.flatMap((p) => (p.mobileRoute ? [p.mobileRoute] : [])));
    const missing = MOBILE_ROUTES.filter((r) => r.access === 'permission' && !covered.has(r.route)).map((r) => r.route);
    expect(missing).toEqual([]);
  });

  it("oracle TZ bilan mos: fan o'qituvchisi roli aynan TEACHING_BOUND ruxsatlariga ega", () => {
    expect([...SCHOOL_ROLES.TEACHER.permissions].sort()).toEqual([...TEACHING_BOUND].sort());
  });
});
