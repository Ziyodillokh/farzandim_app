import { type Permission, roleHas } from '@/auth/permissions';
import type {
  CareRequestStatus,
  CareTopicTag,
  CareUrgency,
  DevelopmentSummary,
  DeviceModeStatus,
  IsoDate,
  OpenRequests,
  ReminderKind,
  RoleKey,
  SchoolClass,
} from '@/data/contracts';
import { addDays, isSchoolDay } from '../calendar';
import { clockMinute, clockNow, clockToday } from '../clock';
import { type Actor, allowedClassIds, currentActor, inScope, latency } from '../context';
import { getTables } from '../db';
import { compareClasses, studentName } from '../lookups';
import { activeSafetySignals } from '../notify';
import { type ParentLinkSummary, parentLinkSummary } from '../parent-links';
import { classModeState, liveEmergency } from '../school-mode-state';
import type { Tables } from '../tables';
import { attendedRate, resolveRecord, type DayCounts } from './attendance';
import { computeCareAggregate, defaultSurvey } from './care-aggregate';
import { type PaymentStats, paymentStats } from './comms-payments';
import { nextOccurrence } from './comms-reminders';
import { audienceTouchesScope, localIso } from './comms-shared';
import { developmentSummary } from './development-summary';
import { lastClosedWeek, learningTotals } from './learning';
import { openRequests } from './notifications';
import { exceptionStatus } from './school-mode-model';

export type DashboardAlertKind =
  | 'EMERGENCY'
  | 'SAFETY_SIGNAL'
  | 'EARLY_EXIT'
  | 'VERIFICATION'
  | 'CARE_URGENT'
  | 'CARE_NEW'
  | 'ABSENT'
  | 'NO_PERMISSION'
  | 'PAYMENT_OVERDUE';
export type DashboardAlert = { kind: DashboardAlertKind; count: number; href: string; tone: 'destructive' | 'warning' | 'info' };

export type ClassToday = { classId: string; className: string; rate: number; arrived: number; total: number; late: number; absent: number };

export type DashboardOverview = {
  date: IsoDate;
  minute: number;
  role: RoleKey;
  actorName: string;
  /** Doiradagi sinflardan kamida bittasi uchun bugun o'quv kunimi. */
  schoolDay: boolean;
  /**
   * Bugungi davomat: `rate` — kelganlar / holati aniqlanganlar (`attendedRate`); hali
   * hech kim aniqlanmagan bo'lsa (decided = 0) — null ("—").
   */
  attendance: { counts: DayCounts; rate: number | null; arrived: number; decided: number } | null;
  classes: ClassToday[] | null;
  schoolMode: {
    restrictedClasses: number;
    activeClasses: number;
    emergency: boolean;
    devices: Record<DeviceModeStatus, number>;
    activeExceptions: number;
  } | null;
  /** Ota-onalar ulanishi: o'quvchilar ulushi va ota-onalar ulushi (`parent-links.ts`). */
  parents: ParentLinkSummary | null;
  /** Rolga mos ochiq so'rovlar (erta ketish, to'lov tekshiruvi) — `attendance.view`. */
  openRequests: OpenRequests | null;
  /** Rivojlanish xulosasi (psixologik testlar) — rolga mos, k-anonim. */
  development: DevelopmentSummary | null;
  alerts: DashboardAlert[];
  upcoming: Array<{ id: string; kind: ReminderKind; title: string; sendAt: string }> | null;
  /** Umumlashgan Bola ovozi (k-anonim) — direktor, administrator, psixolog. */
  care: { participation: number; wellbeing: number | null; requestsThisWeek: string } | null;
  /** Murojaatlar qutisi — faqat psixolog (care.individual). */
  careInbox: {
    newCount: number;
    urgentOpen: number;
    inProgress: number;
    meetingsToday: number;
    recent: Array<{ id: string; studentName: string; className: string; topic: CareTopicTag; urgency: CareUrgency; status: CareRequestStatus; createdAt: string }>;
  } | null;
  /**
   * Growth Learning, oxirgi YOPIQ hafta (`weekStart` — uning dushanbasi): natijalar — faqat ≥ 5 faolli
   * sinflardan (K=5, `learningTotals`). `dueThisWeek` — bugundan 7 kun ichidagi muddatlar.
   */
  learning: {
    weekStart: IsoDate;
    activeStudents: number;
    totalStudents: number;
    completedTasks: number | null;
    avgScore: number | null;
    suppressed: boolean;
    dueThisWeek: number;
  } | null;
  /** Buxgalter (to'lovlar bilan ishlaydi, davomatsiz): to'lov eslatmalari xulosasi va ochiq tekshiruvlar. */
  payments: (PaymentStats & { openVerifications: number }) | null;
};

const EMPTY: DayCounts = { present: 0, late: 0, absent: 0, leftEarly: 0, excused: 0, pending: 0, total: 0 };

function count(counts: DayCounts, status: string | null): DayCounts {
  const next = { ...counts, total: counts.total + 1 };
  if (status === null) next.pending += 1;
  else if (status === 'PRESENT') next.present += 1;
  else if (status === 'LATE') next.late += 1;
  else if (status === 'ABSENT') next.absent += 1;
  else if (status === 'LEFT_EARLY') next.leftEarly += 1;
  else next.excused += 1;
  return next;
}

function sumCounts(a: DayCounts, b: DayCounts): DayCounts {
  return {
    present: a.present + b.present,
    late: a.late + b.late,
    absent: a.absent + b.absent,
    leftEarly: a.leftEarly + b.leftEarly,
    excused: a.excused + b.excused,
    pending: a.pending + b.pending,
    total: a.total + b.total,
  };
}

function attendanceToday(tables: Tables, classIds: Set<string>, today: IsoDate) {
  const stored = new Map(tables.attendance.filter((r) => r.date === today).map((r) => [r.studentId, r]));
  const classes = tables.classes.filter((c) => classIds.has(c.id)).sort(compareClasses);
  let totals = { ...EMPTY };
  const rows: ClassToday[] = [];
  for (const cls of classes) {
    const shift = tables.shifts.find((s) => s.id === cls.shiftId);
    if (!shift || !isSchoolDay(today, shift, tables.holidays)) continue;
    let counts = { ...EMPTY };
    for (const s of tables.students) {
      if (s.archived || s.classId !== cls.id) continue;
      counts = count(counts, resolveRecord(tables, s, today, today, stored.get(s.id))?.status ?? null);
    }
    totals = sumCounts(totals, counts);
    rows.push({
      classId: cls.id,
      className: cls.name,
      rate: attendedRate(counts),
      arrived: counts.present + counts.late + counts.leftEarly,
      total: counts.total,
      late: counts.late,
      absent: counts.absent,
    });
  }
  return { totals, rows };
}

const RECENT_REQUESTS = 5;
const UPCOMING_LIMIT = 5;

function careInbox(tables: Tables, today: IsoDate): DashboardOverview['careInbox'] {
  const open = tables.careRequests.filter((r) => r.status !== 'RESOLVED');
  const students = new Map(tables.students.map((st) => [st.id, st]));
  const classes = new Map(tables.classes.map((c) => [c.id, c.name]));
  const recent = [...open]
    .sort((a, b) => (a.urgency === b.urgency ? b.createdAt.localeCompare(a.createdAt) : a.urgency === 'URGENT' ? -1 : 1))
    .slice(0, RECENT_REQUESTS)
    .map((r) => {
      const st = students.get(r.studentId);
      return {
        id: r.id,
        studentName: st ? studentName(st) : '—',
        className: classes.get(r.classId) ?? '',
        topic: r.topic,
        urgency: r.urgency,
        status: r.status,
        createdAt: r.createdAt,
      };
    });
  return {
    newCount: open.filter((r) => r.status === 'NEW').length,
    urgentOpen: open.filter((r) => r.urgency === 'URGENT').length,
    inProgress: open.filter((r) => r.status === 'IN_PROGRESS' || r.status === 'SCHEDULED').length,
    meetingsToday: open.filter((r) => r.meetingAt?.startsWith(today)).length,
    recent,
  };
}

/** /care sahifasi bilan bir xil hisob (computeCareAggregate) — raqamlar mos tushadi. */
function careAggregate(tables: Tables, today: IsoDate): DashboardOverview['care'] {
  const survey = defaultSurvey(tables);
  if (!survey) return null;
  const agg = computeCareAggregate(tables, survey, 'SCHOOL', today);
  return { participation: agg.participationRate, wellbeing: agg.overall.WELLBEING ?? null, requestsThisWeek: agg.requestsThisWeek };
}

/**
 * /learning bilan bir xil hisob (`learningTotals`): o'rtacha ball faollar soni bo'yicha tortilgan;
 * faqat oxirgi yopiq hafta — joriy hafta natijalari hech qachon ko'rsatilmaydi.
 */
function learningSummary(tables: Tables, classIds: Set<string>, totalStudents: number, today: IsoDate): DashboardOverview['learning'] {
  const week = lastClosedWeek(today);
  const totals = learningTotals(tables.activity.filter((a) => a.weekStart === week && classIds.has(a.classId)));
  const weekEnd = addDays(today, 7);
  return {
    weekStart: week,
    activeStudents: totals.activeStudents,
    totalStudents,
    completedTasks: totals.completedTasks,
    avgScore: totals.avgScore,
    suppressed: totals.suppressed,
    dueThisWeek: tables.assignments.filter((a) => a.dueDate >= today && a.dueDate <= weekEnd && a.classIds.some((c) => classIds.has(c))).length,
  };
}

type Can = (p: Permission) => boolean;

type BlockScope = { classes: SchoolClass[]; classIds: Set<string>; studentIds: Set<string> };

/** Blok doirasi (TZ P14): blokni ochadigan ruxsat bo'yicha sinflar va ulardagi faol o'quvchilar. */
function blockScope(tables: Tables, actor: Actor, permission: Permission): BlockScope {
  const allowed = allowedClassIds(actor, permission);
  const classes = tables.classes.filter((c) => !allowed || allowed.includes(c.id));
  const classIds = new Set(classes.map((c) => c.id));
  const studentIds = new Set(tables.students.filter((s) => !s.archived && classIds.has(s.classId)).map((s) => s.id));
  return { classes, classIds, studentIds };
}

type SchoolModeInput = {
  tables: Tables;
  actor: Actor;
  classes: readonly SchoolClass[];
  studentIds: ReadonlySet<string>;
  today: IsoDate;
  minute: number;
  nowMs: number;
};

function schoolModeSummary({ tables, actor, classes, studentIds, today, minute, nowMs }: SchoolModeInput): NonNullable<DashboardOverview['schoolMode']> {
  const states = classes.map((c) => classModeState(tables, c, today, minute));
  const devices: Record<DeviceModeStatus, number> = { APPLIED: 0, NO_PERMISSION: 0, NO_PHONE: 0, OFFLINE: 0 };
  for (const d of tables.devices) if (studentIds.has(d.studentId)) devices[d.status] += 1;
  return {
    restrictedClasses: states.filter((s) => s.restricted).length,
    activeClasses: states.filter((s) => s.kind === 'LESSON' || s.kind === 'BREAK').length,
    emergency: liveEmergency(tables.emergency).active,
    devices,
    activeExceptions: inScope(actor, 'schoolMode.view', tables.exceptions).filter((e) => exceptionStatus(e, nowMs) === 'ACTIVE').length,
  };
}

/** Xavfsizlik signali havolasi: direktor — /care (umumlashgan), navbatchi — /attendance. */
function safetyHref(can: Can): string {
  if (can('care.aggregate')) return '/care';
  return can('attendance.view') ? '/attendance' : '/dashboard';
}

type AlertInput = {
  tables: Tables;
  actor: Actor;
  can: Can;
  nowMs: number;
  absent: number | null;
  schoolMode: DashboardOverview['schoolMode'];
  payments: DashboardOverview['payments'];
};

function buildAlerts({ tables, actor, can, nowMs, absent, schoolMode, payments }: AlertInput): DashboardAlert[] {
  const alerts: DashboardAlert[] = [];
  const push = (kind: DashboardAlertKind, n: number, href: string, tone: DashboardAlert['tone']) => {
    if (n > 0) alerts.push({ kind, count: n, href, tone });
  };
  if (schoolMode?.emergency) push('EMERGENCY', 1, '/school-mode', 'destructive');
  // Faqat bildirishnoma qabul qiluvchi rollar (direktor, navbatchi) — ism/sinf/matnsiz.
  push('SAFETY_SIGNAL', activeSafetySignals(tables, actor, nowMs), safetyHref(can), 'destructive');
  if (can('care.individual')) {
    const open = tables.careRequests.filter((r) => r.status !== 'RESOLVED');
    push('CARE_URGENT', open.filter((r) => r.urgency === 'URGENT').length, '/care/requests', 'destructive');
    push('CARE_NEW', open.filter((r) => r.status === 'NEW').length, '/care/requests', 'info');
  }
  if (can('attendance.earlyExit')) {
    push('EARLY_EXIT', inScope(actor, 'attendance.earlyExit', tables.earlyExits).filter((e) => e.status === 'PENDING').length, '/attendance/early-exit', 'warning');
  }
  if (absent !== null) push('ABSENT', absent, '/attendance', 'warning');
  if (can('payments.manage')) push('VERIFICATION', tables.verifications.filter((v) => v.status === 'OPEN').length, '/reminders/verifications', 'info');
  if (payments) push('PAYMENT_OVERDUE', payments.overdue, '/reminders/payments', 'warning');
  if (schoolMode) push('NO_PERMISSION', schoolMode.devices.NO_PERMISSION, '/school-mode', 'info');
  return alerts;
}

function upcomingReminders(tables: Tables, actor: Actor, now: Date): NonNullable<DashboardOverview['upcoming']> {
  return tables.reminders
    .filter((r) => r.active)
    .filter((r) => audienceTouchesScope(actor, tables, r.audience))
    .map((r) => ({ r, next: nextOccurrence(r, now) }))
    .filter((x): x is { r: (typeof tables.reminders)[number]; next: Date } => x.next !== null)
    .sort((a, b) => a.next.getTime() - b.next.getTime())
    .slice(0, UPCOMING_LIMIT)
    .map(({ r, next }) => ({ id: r.id, kind: r.kind, title: r.title, sendAt: localIso(next) }));
}

/** Bugungi davomat KPI: qiymat va chiziq bir xil asosda — kelganlar / aniqlanganlar. */
function attendanceKpi(counts: DayCounts): NonNullable<DashboardOverview['attendance']> {
  const decided = counts.total - counts.pending;
  return {
    counts,
    rate: decided > 0 ? attendedRate(counts) : null,
    arrived: counts.present + counts.late + counts.leftEarly,
    decided,
  };
}

export const dashboardService = {
  /** Rolga mos bosh sahifa: ruxsat bo'lmagan bo'lim `null` qaytadi. */
  async overview(): Promise<DashboardOverview> {
    await latency(80, 180);
    const actor = currentActor();
    const can: Can = (p) => roleHas(actor.role, p);
    const tables = getTables();
    const today = clockToday();
    const minute = clockMinute();
    const now = clockNow();
    const nowMs = now.getTime();
    // Har blok o'zini ochadigan ruxsat doirasida (fan o'qituvchisi va sinf rahbari ruxsatlari turli sinflarda amal qiladi).
    const scope = (permission: Permission) => blockScope(tables, actor, permission);
    const schoolDay = scope('dashboard.view').classes.some((c) => {
      const shift = tables.shifts.find((s) => s.id === c.shiftId);
      return Boolean(shift && isSchoolDay(today, shift, tables.holidays));
    });

    const att = can('attendance.view') ? attendanceToday(tables, scope('attendance.view').classIds, today) : null;
    const payments =
      can('payments.manage') && !can('attendance.view')
        ? { ...paymentStats(tables, today), openVerifications: tables.verifications.filter((v) => v.status === 'OPEN').length }
        : null;
    const mode = can('schoolMode.view') ? scope('schoolMode.view') : null;
    const schoolMode = mode ? schoolModeSummary({ tables, actor, classes: mode.classes, studentIds: mode.studentIds, today, minute, nowMs }) : null;
    const learning = can('learning.view') ? scope('learning.view') : null;

    return {
      date: today,
      minute,
      role: actor.role,
      actorName: actor.name,
      schoolDay,
      attendance: att ? attendanceKpi(att.totals) : null,
      classes: att ? att.rows : null,
      schoolMode,
      parents: can('students.view') && !can('care.individual') ? parentLinkSummary(tables, allowedClassIds(actor, 'students.view')) : null,
      openRequests: can('attendance.view') ? openRequests(tables, actor) : null,
      development: can('development.view') ? developmentSummary(tables, actor, today) : null,
      alerts: buildAlerts({ tables, actor, can, nowMs, absent: att ? att.totals.absent : null, schoolMode, payments }),
      upcoming: can('messages.view') ? upcomingReminders(tables, actor, now) : null,
      care: can('care.aggregate') ? careAggregate(tables, today) : null,
      careInbox: can('care.individual') ? careInbox(tables, today) : null,
      learning: learning ? learningSummary(tables, learning.classIds, learning.studentIds.size, today) : null,
      payments,
    };
  },
};
