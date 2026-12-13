import type { RoleKey, Staff, SubstitutionInput, SubstitutionList, SubstitutionStaffOption, SubstitutionView } from '@/data/contracts';
import { ServiceError } from '@/data/contracts';
import { SUBSTITUTION_DAYS_AHEAD, substitutionInputSchema } from '@/data/schemas/timetable';
import { parseOrThrow } from '@/data/schemas/validate';
import { addDays, isoWeekday, isSchoolDay, toLocalIso } from '../calendar';
import { clockNow, clockToday } from '../clock';
import { assertCan, assertClassInScope, currentActor, inScope, latency, newId, writeAudit } from '../context';
import { getTables, transact } from '../db';
import type { MockSubstitution, Tables } from '../tables';

/**
 * Dars o'rinbosarlari (TZ U37, P29c; backend `substitutions.service.ts` bilan bir xil): sinfning ma'lum kundagi darsini boshqa
 * xodim o'tadi — 1-dars bo'lsa, yo'qlamani ham u oladi. `timetable.manage` (sinf rahbari — faqat o'z sinfi). Bugundan
 * `SUBSTITUTION_DAYS_AHEAD` kun oldinga, faqat o'quv kuni va saqlangan jadvalda bor darsga; darsga bitta o'rinbosar.
 * O'tgan kunniki o'chirilmaydi (tarix). Jurnalda.
 */

const PERMISSION = 'timetable.manage';
const LIST_LIMIT = 300;
/** O'rinbosar bo'la oladigan rollar (psixolog va buxgalter — yo'q). */
export const SUBSTITUTE_ROLES: readonly RoleKey[] = ['TEACHER', 'HOMEROOM', 'ADMIN', 'DIRECTOR', 'ACADEMIC_DEPUTY', 'DUTY'];

const substitutionsOf = (t: Tables): MockSubstitution[] => t.substitutions ?? [];
const canSubstitute = (s: Staff) => s.active && SUBSTITUTE_ROLES.includes(s.role);

/** Saqlangan jadvaldagi fan (sinf + sana hafta kuni + dars raqami) yoki `null`. */
function subjectAt(t: Tables, classId: string, date: string, periodNo: number): string | null {
  const weekday = isoWeekday(date);
  const lessons = t.timetables.find((r) => r.classId === classId)?.lessons ?? [];
  return lessons.find((l) => l.weekday === weekday && l.periodNo === periodNo)?.subject ?? null;
}

function view(t: Tables, row: MockSubstitution): SubstitutionView {
  return {
    id: row.id,
    classId: row.classId,
    className: t.classes.find((c) => c.id === row.classId)?.name ?? row.classId,
    date: row.date,
    periodNo: row.periodNo,
    subject: subjectAt(t, row.classId, row.date, row.periodNo),
    staffId: row.staffId,
    staffName: t.staff.find((s) => s.id === row.staffId)?.fullName ?? '',
  };
}

function staffOptions(t: Tables): SubstitutionStaffOption[] {
  return t.staff
    .filter(canSubstitute)
    .map((s) => ({ staffId: s.id, fullName: s.fullName }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName) || a.staffId.localeCompare(b.staffId));
}

const byDateLessonClass = (a: MockSubstitution, b: MockSubstitution) =>
  a.date.localeCompare(b.date) || a.periodNo - b.periodNo || a.classId.localeCompare(b.classId);

/** Sinf va xodim o'chirilsa — yozuv ham yo'q (backend `onDelete: Cascade`). */
const isLinked = (t: Tables, row: MockSubstitution) => t.classes.some((c) => c.id === row.classId) && t.staff.some((s) => s.id === row.staffId);

function auditParams(row: Pick<SubstitutionView, 'className' | 'date' | 'periodNo' | 'staffName'>) {
  return { name: row.className, date: row.date, periodNo: row.periodNo, staffName: row.staffName };
}

/** Sana oralig'i, o'quv kuni, jadvaldagi dars va xodim (backend tartibida); xato — VALIDATION `maydon: kalit`. */
function assertSlot(t: Tables, classId: string, shiftId: string, input: SubstitutionInput): Staff {
  const today = clockToday();
  if (input.date < today || input.date > addDays(today, SUBSTITUTION_DAYS_AHEAD)) {
    throw new ServiceError('VALIDATION', 'date: errors.substitution.outOfRange');
  }
  const shift = t.shifts.find((s) => s.id === shiftId);
  if (!shift || !isSchoolDay(input.date, shift, t.holidays)) throw new ServiceError('VALIDATION', 'date: errors.substitution.notSchoolDay');
  if (subjectAt(t, classId, input.date, input.periodNo) === null) throw new ServiceError('VALIDATION', 'periodNo: errors.substitution.noLesson');
  const staff = t.staff.find((s) => s.id === input.staffId && canSubstitute(s));
  if (!staff) throw new ServiceError('VALIDATION', 'staffId: errors.substitution.staff');
  return staff;
}

export const substitutionMethods = {
  /** Bugundan boshlab tayinlanganlar (doiradagi sinflar, ixtiyoriy `classId`) va o'rinbosar tanlovi uchun xodimlar. */
  async substitutions(classId?: string): Promise<SubstitutionList> {
    await latency(60, 140);
    const actor = currentActor();
    assertCan(actor, PERMISSION);
    const filter = classId?.trim() || null;
    if (filter) assertClassInScope(actor, PERMISSION, filter);
    const t = getTables();
    const today = clockToday();
    const rows = inScope(actor, PERMISSION, substitutionsOf(t))
      .filter((r) => r.date >= today && (!filter || r.classId === filter) && isLinked(t, r))
      .sort(byDateLessonClass)
      .slice(0, LIST_LIMIT);
    return { items: rows.map((r) => view(t, r)), staff: staffOptions(t) };
  },

  /** O'rinbosar tayinlash: shu dars uchun allaqachon bor bo'lsa — CONFLICT. */
  async addSubstitution(input: SubstitutionInput): Promise<SubstitutionView> {
    await latency();
    const actor = currentActor();
    assertCan(actor, PERMISSION);
    const cls = getTables().classes.find((c) => c.id === input.classId);
    if (!cls) throw new ServiceError('NOT_FOUND', input.classId);
    assertClassInScope(actor, PERMISSION, cls.id);
    const data = parseOrThrow(substitutionInputSchema, input);
    return transact((t) => {
      const staff = assertSlot(t, cls.id, cls.shiftId, data);
      const taken = substitutionsOf(t).some((r) => r.classId === cls.id && r.date === data.date && r.periodNo === data.periodNo);
      if (taken) throw new ServiceError('CONFLICT', 'timetable.substitution: this lesson already has a substitute');
      const row: MockSubstitution = {
        id: newId('sub'),
        classId: cls.id,
        date: data.date,
        periodNo: data.periodNo,
        staffId: staff.id,
        createdAt: toLocalIso(clockNow()),
      };
      t.substitutions = [...substitutionsOf(t), row];
      const created = view(t, row);
      const summary = `${cls.name}: ${row.date}, ${row.periodNo}-dars — o'rinbosar ${staff.fullName}`;
      writeAudit(t, actor, 'CLASSES', 'timetable.substitute', summary, row.id, null, created, auditParams(created));
      return created;
    });
  },

  /** O'rinbosarni olib tashlash: o'tgan kunniki — CONFLICT (saqlanadi). */
  async removeSubstitution(id: string): Promise<{ id: string }> {
    await latency();
    const actor = currentActor();
    assertCan(actor, PERMISSION);
    const found = substitutionsOf(getTables()).find((r) => r.id === id);
    if (!found) throw new ServiceError('NOT_FOUND', id);
    assertClassInScope(actor, PERMISSION, found.classId);
    if (found.date < clockToday()) throw new ServiceError('CONFLICT', 'timetable.substitution: past substitutions are kept');
    return transact((t) => {
      const row = substitutionsOf(t).find((r) => r.id === id);
      if (!row) throw new ServiceError('NOT_FOUND', id);
      const before = { ...view(t, row), subject: null };
      t.substitutions = substitutionsOf(t).filter((r) => r.id !== id);
      const summary = `${before.className}: ${row.date}, ${row.periodNo}-dars — o'rinbosar olib tashlandi (${before.staffName})`;
      writeAudit(t, actor, 'CLASSES', 'timetable.substituteRemove', summary, row.id, before, null, auditParams(before));
      return { id: row.id };
    });
  },
};
