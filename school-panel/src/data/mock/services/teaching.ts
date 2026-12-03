import type { RoleKey, SubjectKey, TeachingAssignment, TeachingFilter } from '@/data/contracts';
import { ServiceError, SUBJECT_KEYS } from '@/data/contracts';
import { teachingCreateSchema, teachingUpdateSchema, type TeachingCreateInput, type TeachingUpdateInput } from '@/data/schemas/teaching';
import { parseOrThrow } from '@/data/schemas/validate';
import { toLocalIso } from '../calendar';
import { clockNow, clockToday } from '../clock';
import { type Actor, assertCan, currentActor, latency, newId, writeAudit } from '../context';
import { getTables, transact } from '../db';
import { compareClasses } from '../lookups';
import type { MockTeachingAssignment, Tables } from '../tables';
import { isTeachingActive, isTeachingOpen, sameTeachingGroup, syncTeacherClassIds, teachingEndFor, teachingSpansOverlap } from '../teaching';

/**
 * «Dars yuklamasi» (demo): backend `GET/POST/PATCH /school/teaching-assignments` bilan bir xil qoidalar. Faqat `teaching.manage`
 * (direktor, administrator). Yuklama — fan o'qituvchisi sinf doirasining va uning xodim formasidagi sinflarining yagona manbai.
 */
const TEACHING_ROLES: readonly RoleKey[] = ['TEACHER', 'HOMEROOM'];
const DUPLICATE = 'TEACHING_DUPLICATE';
const SUBJECT_ORDER = new Map<SubjectKey, number>(SUBJECT_KEYS.map((k, i) => [k, i]));

type AuditAction = 'teaching.assign' | 'teaching.update' | 'teaching.end';

/** Fan tartibi: belgilanmagan birinchi, keyin lug'at tartibida (backend enum tartibi). */
const subjectRank = (subject: SubjectKey | null): number => (subject === null ? -1 : (SUBJECT_ORDER.get(subject) ?? SUBJECT_KEYS.length));

function toView(t: Tables, a: MockTeachingAssignment, today: string): TeachingAssignment | null {
  const staff = t.staff.find((s) => s.id === a.staffId);
  const cls = t.classes.find((c) => c.id === a.classId);
  if (!staff || !cls) return null;
  return {
    id: a.id,
    staffId: a.staffId,
    staffName: staff.fullName,
    staffRole: staff.role,
    classId: a.classId,
    className: cls.name,
    subject: a.subject,
    groupName: a.groupName,
    startsOn: a.startsOn,
    endsOn: a.endsOn,
    active: isTeachingActive(a, today),
    createdAt: a.createdAt,
  };
}

function viewOrThrow(t: Tables, a: MockTeachingAssignment, today: string): TeachingAssignment {
  const view = toView(t, a, today);
  if (!view) throw new ServiceError('NOT_FOUND', a.id);
  return view;
}

function compareRows(t: Tables) {
  const classes = new Map(t.classes.map((c) => [c.id, c]));
  return (a: TeachingAssignment, b: TeachingAssignment): number => {
    const ca = classes.get(a.classId);
    const cb = classes.get(b.classId);
    return (
      (ca && cb ? compareClasses(ca, cb) : a.className.localeCompare(b.className, 'uz')) ||
      subjectRank(a.subject) - subjectRank(b.subject) ||
      a.staffName.localeCompare(b.staffName, 'uz') ||
      (a.groupName ?? '').localeCompare(b.groupName ?? '', 'uz') ||
      a.startsOn.localeCompare(b.startsOn)
    );
  };
}

type Candidate = Pick<MockTeachingAssignment, 'staffId' | 'classId' | 'subject' | 'groupName' | 'startsOn' | 'endsOn'> & { id?: string };

/**
 * Takror (409 `TEACHING_DUPLICATE`): bir xil xodim, sinf, fan va guruh (katta-kichik harfsiz; `null` — butun sinf) va muddatlari
 * kesishadi. Bekor qilingan qator (`endsOn < startsOn`) hisoblanmaydi.
 */
function assertNotDuplicate(t: Tables, row: Candidate): void {
  const clash = t.teachingAssignments.some(
    (a) =>
      a.id !== row.id &&
      a.staffId === row.staffId &&
      a.classId === row.classId &&
      a.subject === row.subject &&
      sameTeachingGroup(a.groupName, row.groupName) &&
      teachingSpansOverlap(a, row),
  );
  if (clash) throw new ServiceError('CONFLICT', 'teaching duplicate', DUPLICATE);
}

/** Yuklama beriladigan xodim: faol fan o'qituvchisi yoki sinf rahbari. */
function assertEligibleStaff(t: Tables, staffId: string): void {
  const staff = t.staff.find((s) => s.id === staffId);
  if (!staff || !staff.active || !TEACHING_ROLES.includes(staff.role)) throw new ServiceError('VALIDATION', 'staffId: errors.form.teachingStaff');
}

/** Audit uchun ixcham ko'rinish (backend `teachingAuditView`). */
const auditView = (a: MockTeachingAssignment) => ({
  staffId: a.staffId,
  classId: a.classId,
  subject: a.subject,
  groupName: a.groupName,
  startsOn: a.startsOn,
  endsOn: a.endsOn,
});

/** Audit (backend bilan bir xil): `teaching.assign` / `teaching.update` / `teaching.end`, modul STAFF, `{ staff, className, subject[, endsOn] }`. */
function audit(t: Tables, actor: Actor, action: AuditAction, before: MockTeachingAssignment | null, after: MockTeachingAssignment): void {
  const staff = t.staff.find((s) => s.id === after.staffId)?.fullName ?? after.staffId;
  const className = t.classes.find((c) => c.id === after.classId)?.name ?? after.classId;
  const ended = action === 'teaching.end' && after.endsOn ? after.endsOn : null;
  const params = { staff, className, subject: after.subject ?? '', ...(ended && { endsOn: ended }) };
  const what = `${staff} — ${className}, ${after.subject ?? 'fan belgilanmagan'}${after.groupName ? ` (${after.groupName})` : ''}`;
  const summary =
    action === 'teaching.assign' ? `Dars yuklamasi berildi: ${what}` : ended ? `Dars yuklamasi tugatildi (${ended}): ${what}` : `Dars yuklamasi yangilandi: ${what}`;
  writeAudit(t, actor, 'STAFF', action, summary, after.id, before && auditView(before), auditView(after), params);
}

/**
 * PATCH da takror tekshiruvi kerakmi (backend `needsDuplicateCheck`): kalit (fan / guruh, guruh registrsiz) o'zgardi yoki muddat
 * uzaydi (tugash olib tashlandi yoki keyinroq). Qisqartirish (tugatish) yangi kesishma yaratmaydi.
 */
function needsDuplicateCheck(before: MockTeachingAssignment, next: MockTeachingAssignment): boolean {
  if (before.subject !== next.subject || !sameTeachingGroup(before.groupName, next.groupName)) return true;
  return before.endsOn !== null && (next.endsOn === null || next.endsOn > before.endsOn);
}

export const teachingService = {
  /** Ro'yxat: standart — ochiqlari (bugun amaldagi va keyin boshlanadigan), `all` — hammasi. Tartib: sinf → fan (belgilanmagan birinchi) → xodim. */
  async list(filter: TeachingFilter = {}): Promise<TeachingAssignment[]> {
    await latency(60, 140);
    const actor = currentActor();
    assertCan(actor, 'teaching.manage');
    const t = getTables();
    const today = clockToday();
    const all = filter.status === 'all';
    return t.teachingAssignments
      .filter((a) => (!filter.classId || a.classId === filter.classId) && (!filter.staffId || a.staffId === filter.staffId))
      .filter((a) => all || isTeachingOpen(a, today))
      .map((a) => toView(t, a, today))
      .filter((v): v is TeachingAssignment => v !== null)
      .sort(compareRows(t));
  },

  async create(input: TeachingCreateInput): Promise<TeachingAssignment> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'teaching.manage');
    const data = parseOrThrow(teachingCreateSchema, input);
    return transact((t) => {
      assertEligibleStaff(t, data.staffId);
      if (!t.classes.some((c) => c.id === data.classId)) throw new ServiceError('NOT_FOUND', data.classId);
      const today = clockToday();
      const draft: Candidate = { staffId: data.staffId, classId: data.classId, subject: data.subject, groupName: data.groupName, startsOn: data.startsOn ?? today, endsOn: null };
      assertNotDuplicate(t, draft);
      const row: MockTeachingAssignment = { id: newId('ta'), ...draft, createdAt: toLocalIso(clockNow()), createdById: actor.staffId };
      t.teachingAssignments = [...t.teachingAssignments, row];
      syncTeacherClassIds(t, row.staffId, today);
      audit(t, actor, 'teaching.assign', null, row);
      return viewOrThrow(t, row, today);
    });
  },

  /** Fan / guruhni o'zgartirish yoki yakunlash (`endsOn` — kecha). O'zgarish bo'lmasa — qator auditsiz qaytadi. */
  async update(id: string, input: TeachingUpdateInput): Promise<TeachingAssignment> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'teaching.manage');
    const data = parseOrThrow(teachingUpdateSchema, input);
    return transact((t) => {
      const before = t.teachingAssignments.find((a) => a.id === id);
      if (!before) throw new ServiceError('NOT_FOUND', id);
      const today = clockToday();
      const next: MockTeachingAssignment = {
        ...before,
        ...(data.subject !== undefined && { subject: data.subject }),
        ...(data.groupName !== undefined && { groupName: data.groupName }),
        ...(data.endsOn !== undefined && { endsOn: data.endsOn }),
        ...(data.end && { endsOn: teachingEndFor(before, today) }),
      };
      if (next.subject === before.subject && next.groupName === before.groupName && next.endsOn === before.endsOn) return viewOrThrow(t, before, today);
      if (needsDuplicateCheck(before, next)) assertNotDuplicate(t, next);
      t.teachingAssignments = t.teachingAssignments.map((a) => (a.id === id ? next : a));
      syncTeacherClassIds(t, next.staffId, today);
      // Tugash sanasi qo'yildi (o'zgardi) — `teaching.end`; olib tashlandi yoki boshqa maydon — `teaching.update`.
      const ended = next.endsOn !== before.endsOn && next.endsOn !== null;
      audit(t, actor, ended ? 'teaching.end' : 'teaching.update', before, next);
      return viewOrThrow(t, next, today);
    });
  },
};
