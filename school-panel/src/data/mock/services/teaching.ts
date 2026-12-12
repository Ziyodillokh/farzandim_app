import type { CustomSubject, IsoDate, RoleKey, SubjectKey, TeachingAssignment, TeachingFilter, TimetableTeachingSync } from '@/data/contracts';
import { ServiceError, SUBJECT_KEYS } from '@/data/contracts';
import {
  CUSTOM_SUBJECT_MAX,
  CUSTOM_SUBJECT_MIN,
  type CustomSubjectCreateInput,
  customSubjectCreateSchema,
  teachingCreateSchema,
  teachingUpdateSchema,
  type TeachingCreateInput,
  type TeachingUpdateInput,
} from '@/data/schemas/teaching';
import { parseOrThrow } from '@/data/schemas/validate';
import { builtinSubjectOf, subjectNameKey } from '@/lib/school-subjects';
import { toLocalIso } from '../calendar';
import { clockNow, clockToday } from '../clock';
import { type Actor, assertCan, assertCanAny, currentActor, latency, newId, writeAudit } from '../context';
import { getTables, transact } from '../db';
import { compareClasses } from '../lookups';
import type { MockCustomSubject, MockTeachingAssignment, Tables } from '../tables';
import { isTeachingActive, isTeachingOpen, sameTeachingGroup, syncTeacherClassIds, teachingEndFor, teachingSpansOverlap } from '../teaching';
import { lessonSubjectTarget, planTeachingSync, type SyncLesson } from '../timetable-teaching-sync';

/**
 * «Dars yuklamasi» (demo): backend `GET/POST/PATCH /school/teaching-assignments` bilan bir xil qoidalar. Faqat `teaching.manage`
 * (direktor, administrator). Yuklama — fan o'qituvchisi sinf doirasining va uning xodim formasidagi sinflarining yagona manbai.
 */
const TEACHING_ROLES: readonly RoleKey[] = ['TEACHER', 'HOMEROOM'];
const DUPLICATE = 'TEACHING_DUPLICATE';
const SUBJECT_ORDER = new Map<SubjectKey, number>(SUBJECT_KEYS.map((k, i) => [k, i]));
/** Maktab fanlari chegarasi (backend bilan bir xil). */
const MAX_CUSTOM_SUBJECTS = 100;

type AuditAction = 'teaching.assign' | 'teaching.update' | 'teaching.end';

const customSubjectsOf = (t: Tables): MockCustomSubject[] => t.customSubjects ?? [];
const customIdOf = (a: Pick<MockTeachingAssignment, 'customSubjectId'>): string | null => a.customSubjectId ?? null;
const customNameOf = (t: Tables, id: string | null): string | null => (id ? (customSubjectsOf(t).find((s) => s.id === id)?.name ?? null) : null);

/** Maktab fani shu maktabda bormi (yo'q — 400, backend bilan bir xil). */
function assertCustomSubject(t: Tables, id: string | null | undefined): void {
  if (id && !customSubjectsOf(t).some((s) => s.id === id)) throw new ServiceError('VALIDATION', 'customSubjectId: errors.form.required');
}

/** Qatorning maktab fani: lug'atdagi fanga o'tilsa — olib tashlanadi (`customSubjectId` faqat `OTHER` bilan). */
function nextCustomId(before: MockTeachingAssignment, data: { subject?: SubjectKey | null; customSubjectId?: string | null }): string | null {
  if (data.customSubjectId) return data.customSubjectId;
  const subject = data.subject !== undefined ? data.subject : before.subject;
  if (subject !== 'OTHER') return null;
  return data.customSubjectId !== undefined ? data.customSubjectId : data.subject !== undefined && data.subject !== before.subject ? null : customIdOf(before);
}

function toCustomView(t: Tables, s: MockCustomSubject): CustomSubject {
  return { id: s.id, name: s.name, inUse: t.teachingAssignments.some((a) => customIdOf(a) === s.id) };
}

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
    customSubjectId: customIdOf(a),
    subjectName: customNameOf(t, customIdOf(a)),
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
      (a.subjectName ?? '').localeCompare(b.subjectName ?? '', 'uz') ||
      a.staffName.localeCompare(b.staffName, 'uz') ||
      (a.groupName ?? '').localeCompare(b.groupName ?? '', 'uz') ||
      a.startsOn.localeCompare(b.startsOn)
    );
  };
}

type Candidate = Pick<MockTeachingAssignment, 'staffId' | 'classId' | 'subject' | 'customSubjectId' | 'groupName' | 'startsOn' | 'endsOn'> & { id?: string };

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
      customIdOf(a) === customIdOf(row) &&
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
  customSubjectId: customIdOf(a),
  groupName: a.groupName,
  startsOn: a.startsOn,
  endsOn: a.endsOn,
});

/** Audit (backend bilan bir xil): `teaching.assign` / `teaching.update` / `teaching.end`, modul STAFF, `{ staff, className, subject[, endsOn] }`. */
function audit(t: Tables, actor: Actor, action: AuditAction, before: MockTeachingAssignment | null, after: MockTeachingAssignment, note = ''): void {
  const staff = t.staff.find((s) => s.id === after.staffId)?.fullName ?? after.staffId;
  const className = t.classes.find((c) => c.id === after.classId)?.name ?? after.classId;
  const ended = action === 'teaching.end' && after.endsOn ? after.endsOn : null;
  const subject = customNameOf(t, customIdOf(after)) ?? after.subject;
  const params = { staff, className, subject: subject ?? '', ...(ended && { endsOn: ended }) };
  const what = `${staff} — ${className}, ${subject ?? 'fan belgilanmagan'}${after.groupName ? ` (${after.groupName})` : ''}`;
  const summary =
    action === 'teaching.assign' ? `Dars yuklamasi berildi: ${what}` : ended ? `Dars yuklamasi tugatildi (${ended}): ${what}` : `Dars yuklamasi yangilandi: ${what}`;
  writeAudit(t, actor, 'STAFF', action, `${summary}${note}`, after.id, before && auditView(before), auditView(after), params);
}

/**
 * Dars jadvalidan dars yuklamasi (backend `TimetableService.replace`, faqat `teaching.manage`; qoidalar — `timetable-teaching-sync.ts`).
 * Aniq o'qituvchili darsning fani lug'atda ham, maktab fanlarida ham bo'lmasa — maktab fani yaratiladi. `t` — `transact` qoralamasi.
 */
export function syncTeachingFromTimetable(
  t: Tables,
  actor: Actor,
  classId: string,
  lessons: readonly { subject: string; teacherStaffId: string | null }[],
  today: IsoDate,
): TimetableTeachingSync {
  // Avval aniq o'qituvchili darslar uchun yetishmagan maktab fanlari (backend kabi), keyin barcha darslar yangi ro'yxat bilan.
  lessons.forEach((lesson, index) => {
    const target = lesson.teacherStaffId ? lessonSubjectTarget(lesson.subject, customSubjectsOf(t)) : null;
    if (!target || !('newCustomName' in target)) return;
    const name = target.newCustomName;
    if (name.length < CUSTOM_SUBJECT_MIN) throw new ServiceError('VALIDATION', `lessons.${index}.subject: errors.form.tooShort`);
    if (name.length > CUSTOM_SUBJECT_MAX) throw new ServiceError('VALIDATION', `lessons.${index}.subject: errors.form.tooLong`);
    if (customSubjectsOf(t).length >= MAX_CUSTOM_SUBJECTS) throw new ServiceError('VALIDATION', `lessons.${index}.subject: errors.form.customSubjectLimit`);
    const row: MockCustomSubject = { id: newId('subj'), name, nameKey: subjectNameKey(name), createdAt: toLocalIso(clockNow()), createdById: actor.staffId };
    t.customSubjects = [...customSubjectsOf(t), row];
    writeAudit(t, actor, 'STAFF', 'subject.create', `Maktab fani qo'shildi: ${name} (dars jadvalidan)`, row.id, null, { name }, { name });
  });
  const synced = lessons.flatMap((lesson): SyncLesson[] => {
    const target = lessonSubjectTarget(lesson.subject, customSubjectsOf(t));
    return target && !('newCustomName' in target) ? [{ teacherStaffId: lesson.teacherStaffId, target }] : [];
  });
  const open = t.teachingAssignments.filter((a) => a.classId === classId && isTeachingOpen(a, today));
  const plan = planTeachingSync({ lessons: synced, open, today });
  const note = ' (dars jadvalidan)';
  const created = plan.create.map(
    (c): MockTeachingAssignment => ({
      id: newId('ta'),
      staffId: c.staffId,
      classId,
      subject: c.subject,
      customSubjectId: c.customSubjectId,
      groupName: null,
      startsOn: today,
      endsOn: null,
      createdAt: toLocalIso(clockNow()),
      createdById: actor.staffId,
    }),
  );
  const ending = new Set(plan.end);
  const endedRows: { before: MockTeachingAssignment; after: MockTeachingAssignment }[] = [];
  t.teachingAssignments = [
    ...t.teachingAssignments.map((a) => {
      if (!ending.has(a.id)) return a;
      const after = { ...a, endsOn: teachingEndFor(a, today) };
      endedRows.push({ before: a, after });
      return after;
    }),
    ...created,
  ];
  for (const row of created) audit(t, actor, 'teaching.assign', null, row, note);
  for (const { before, after } of endedRows) audit(t, actor, 'teaching.end', before, after, note);
  for (const staffId of new Set([...created, ...endedRows.map((e) => e.after)].map((a) => a.staffId))) syncTeacherClassIds(t, staffId, today);
  return { created: created.length, ended: endedRows.length };
}

/**
 * PATCH da takror tekshiruvi kerakmi (backend `needsDuplicateCheck`): kalit (fan / guruh, guruh registrsiz) o'zgardi yoki muddat
 * uzaydi (tugash olib tashlandi yoki keyinroq). Qisqartirish (tugatish) yangi kesishma yaratmaydi.
 */
function needsDuplicateCheck(before: MockTeachingAssignment, next: MockTeachingAssignment): boolean {
  if (before.subject !== next.subject || customIdOf(before) !== customIdOf(next) || !sameTeachingGroup(before.groupName, next.groupName)) return true;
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
      assertCustomSubject(t, data.customSubjectId);
      const draft: Candidate = {
        staffId: data.staffId,
        classId: data.classId,
        subject: data.subject,
        customSubjectId: data.subject === 'OTHER' ? (data.customSubjectId ?? null) : null,
        groupName: data.groupName, startsOn: data.startsOn ?? today, endsOn: null };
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
      assertCustomSubject(t, data.customSubjectId);
      const next: MockTeachingAssignment = {
        ...before,
        ...(data.subject !== undefined && { subject: data.subject }),
        // Maktab fani berilsa — fan `OTHER` (fan yuborilmagan bo'lsa ham, backend `nextSubjectOf` bilan bir xil).
        ...(data.customSubjectId && { subject: 'OTHER' as const }),
        customSubjectId: nextCustomId(before, data),
        ...(data.groupName !== undefined && { groupName: data.groupName }),
        ...(data.endsOn !== undefined && { endsOn: data.endsOn }),
        ...(data.end && { endsOn: teachingEndFor(before, today) }),
      };
      const unchanged =
        next.subject === before.subject && next.customSubjectId === customIdOf(before) && next.groupName === before.groupName && next.endsOn === before.endsOn;
      if (unchanged) return viewOrThrow(t, before, today);
      if (needsDuplicateCheck(before, next)) assertNotDuplicate(t, next);
      t.teachingAssignments = t.teachingAssignments.map((a) => (a.id === id ? next : a));
      syncTeacherClassIds(t, next.staffId, today);
      // Tugash sanasi qo'yildi (o'zgardi) — `teaching.end`; olib tashlandi yoki boshqa maydon — `teaching.update`.
      const ended = next.endsOn !== before.endsOn && next.endsOn !== null;
      audit(t, actor, ended ? 'teaching.end' : 'teaching.update', before, next);
      return viewOrThrow(t, next, today);
    });
  },

  /** Maktab fanlari (lug'atda yo'q), nomi bo'yicha. Dars yuklamasi yoki jadvalini boshqaruvchilar ko'radi. */
  async customSubjects(): Promise<CustomSubject[]> {
    await latency(40, 100);
    assertCanAny(currentActor(), ['teaching.manage', 'timetable.manage']);
    const t = getTables();
    return customSubjectsOf(t)
      .map((s) => toCustomView(t, s))
      .sort((a, b) => a.name.localeCompare(b.name, 'uz'));
  },

  /**
   * Maktab fani qo'shish. Shu nomli fan bor bo'lsa — o'sha qaytadi (takror yaratilmaydi); lug'atdagi fan nomi — 409
   * `SUBJECT_BUILTIN` (lug'atdan tanlanadi).
   */
  async createCustomSubject(input: CustomSubjectCreateInput): Promise<CustomSubject> {
    await latency();
    const actor = currentActor();
    assertCanAny(actor, ['teaching.manage', 'timetable.manage']);
    const { name } = parseOrThrow(customSubjectCreateSchema, input);
    return transact((t) => {
      if (builtinSubjectOf(name)) throw new ServiceError('CONFLICT', 'subject builtin', 'SUBJECT_BUILTIN');
      const nameKey = subjectNameKey(name);
      const existing = customSubjectsOf(t).find((s) => s.nameKey === nameKey);
      if (existing) return toCustomView(t, existing);
      if (customSubjectsOf(t).length >= MAX_CUSTOM_SUBJECTS) throw new ServiceError('VALIDATION', 'name: errors.form.customSubjectLimit');
      const row: MockCustomSubject = { id: newId('subj'), name, nameKey, createdAt: toLocalIso(clockNow()), createdById: actor.staffId };
      t.customSubjects = [...customSubjectsOf(t), row];
      writeAudit(t, actor, 'STAFF', 'subject.create', `Maktab fani qo'shildi: ${name}`, row.id, null, { name }, { name });
      return toCustomView(t, row);
    });
  },

  /** Maktab fanini o'chirish (`teaching.manage`): dars yuklamasida ishlatilgan bo'lsa — 409 `SUBJECT_IN_USE`. Jadval kataklari matn — tegilmaydi. */
  async deleteCustomSubject(id: string): Promise<void> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'teaching.manage');
    transact((t) => {
      const row = customSubjectsOf(t).find((s) => s.id === id);
      if (!row) throw new ServiceError('NOT_FOUND', id);
      if (t.teachingAssignments.some((a) => customIdOf(a) === id)) throw new ServiceError('CONFLICT', 'subject in use', 'SUBJECT_IN_USE');
      t.customSubjects = customSubjectsOf(t).filter((s) => s.id !== id);
      writeAudit(t, actor, 'STAFF', 'subject.delete', `Maktab fani o'chirildi: ${row.name}`, id, { name: row.name }, null, { name: row.name });
    });
  },
};
