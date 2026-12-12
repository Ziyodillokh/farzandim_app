import { roleHas } from '@/auth/permissions';
import type {
  ClassTimetable,
  RoleKey,
  SavedClassTimetable,
  TimetableInput,
  TimetableLessonView,
  TimetableStoredLesson,
  TimetableTeacherOption,
  TimetableWeekday,
} from '@/data/contracts';
import { ServiceError } from '@/data/contracts';
import { timetableInputSchema } from '@/data/schemas/timetable';
import { parseOrThrow } from '@/data/schemas/validate';
import { clockToday } from '../clock';
import { assertCan, assertClassInScope, currentActor, latency, writeAudit } from '../context';
import { getTables, transact } from '../db';
import { normalizeText, resolveLessonTeacher, type TeachingCandidate } from '../lesson-teacher';
import type { Tables } from '../tables';
import { isTeachingActive } from '../teaching';
import { syncTeachingFromTimetable } from './teaching';
import { substitutionMethods } from './timetable-substitutions';

/**
 * Sinf dars jadvali. Ko'rish — `classes.view` (sinf rahbari/o'qituvchi: faqat o'z sinfi),
 * tahrirlash — `timetable.manage` (direktor/admin: butun maktab, sinf rahbari: o'z sinfi).
 * `PUT` haftani to'liq almashtiradi; kun/davr noto'g'ri yoki takror bo'lsa — VALIDATION.
 * Darsning o'qituvchisi (TZ P16, backend bilan bir xil): katakda tanlangan xodim (`teacherStaffId`) qo'lda bog'lanadi, aks holda
 * o'qishda faol dars yuklamalaridan aniqlanadi. `teaching.manage` egasi saqlasa — dars yuklamasi jadvaldan tuziladi
 * (`syncTeachingFromTimetable`); sinf rahbari faqat shu sinfda dars beradiganni tanlay oladi (jadval huquq bermaydi).
 * Dars o'rinbosarlari (TZ U37) — `timetable-substitutions.ts`.
 */

/** Mock darsining id'si — sinf va katakdan (backend'da — qator id'si). */
const LESSON_ID_PREFIX = 'ttl';
const lessonIdOf = (classId: string, l: { weekday: number; periodNo: number }) => `${LESSON_ID_PREFIX}~${classId}~${l.weekday}~${l.periodNo}`;

/** Sinfning faol dars yuklamalari, faqat faol xodimlar (backend `teachingCandidatesOf`). */
function candidatesOf(t: Tables, classId: string): TeachingCandidate[] {
  const today = clockToday();
  return t.teachingAssignments
    .filter((a) => a.classId === classId && isTeachingActive(a, today))
    .flatMap((a) => {
      const staff = t.staff.find((s) => s.id === a.staffId && s.active);
      const customName = a.customSubjectId ? (t.customSubjects ?? []).find((s) => s.id === a.customSubjectId)?.name ?? null : null;
      return staff ? [{ staffId: a.staffId, fullName: staff.fullName, subject: a.subject, customName }] : [];
    });
}

function teacherOptions(candidates: readonly TeachingCandidate[]): TimetableTeacherOption[] {
  const staffIds = [...new Set(candidates.map((c) => c.staffId))];
  return staffIds
    .map((staffId) => {
      const rows = candidates.filter((c) => c.staffId === staffId);
      const subjects = [...new Set(rows.flatMap((c) => (c.subject ? [c.subject] : [])))].sort();
      const customSubjects = [...new Set(rows.flatMap((c) => (c.customName ? [c.customName] : [])))].sort((a, b) => a.localeCompare(b, 'uz'));
      return { staffId, fullName: rows[0]?.fullName ?? '', subjects, customSubjects };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName) || a.staffId.localeCompare(b.staffId));
}

/** `teacherPinned` — bog'lanish AMALDA: «o'qituvchisiz» yoki yuklamasi faol xodimga (eskirgani — avtomatik, `false`). */
function lessonView(classId: string, stored: TimetableStoredLesson, candidates: readonly TeachingCandidate[]): TimetableLessonView {
  const { teacherStaffId = null, teacherPinned = false, ...lesson } = stored;
  const resolved = resolveLessonTeacher({ subject: lesson.subject, teacherName: lesson.teacherName ?? null, teacherStaffId, teacherPinned }, candidates);
  const fullName = resolved ? candidates.find((c) => c.staffId === resolved.staffId)?.fullName : undefined;
  const pinInEffect = teacherPinned && (teacherStaffId === null || candidates.some((c) => c.staffId === teacherStaffId));
  return { ...lesson, id: lessonIdOf(classId, lesson), teacher: resolved && fullName ? { ...resolved, fullName } : null, teacherPinned: pinInEffect };
}

function snapshot(t: Tables, classId: string): ClassTimetable {
  const cls = t.classes.find((c) => c.id === classId);
  const shift = cls ? t.shifts.find((s) => s.id === cls.shiftId) : undefined;
  if (!cls || !shift) throw new ServiceError('NOT_FOUND', classId);
  const record = t.timetables.find((r) => r.classId === classId);
  const candidates = candidatesOf(t, classId);
  return {
    classId,
    shift: { id: shift.id, name: shift.name, periods: shift.periods.map((p) => ({ ...p })) },
    lessons: (record?.lessons ?? []).map((l) => lessonView(classId, l, candidates)),
    teachers: teacherOptions(candidates),
  };
}

/** Darsga bog'lanadigan rollar (backend `TEACHING_ROLES`). */
const TEACHING_ROLES: readonly RoleKey[] = ['TEACHER', 'HOMEROOM'];

const sameSlot = (a: { weekday: number; periodNo: number }, b: { weekday: number; periodNo: number }) => a.weekday === b.weekday && a.periodNo === b.periodNo;

export const timetableService = {
  async get(classId: string): Promise<ClassTimetable> {
    await latency(60, 140);
    const actor = currentActor();
    assertCan(actor, 'classes.view');
    const t = getTables();
    if (!t.classes.some((c) => c.id === classId)) throw new ServiceError('NOT_FOUND', classId);
    assertClassInScope(actor, 'classes.view', classId);
    return snapshot(t, classId);
  },

  async save(classId: string, input: TimetableInput): Promise<SavedClassTimetable> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'timetable.manage');
    if (!getTables().classes.some((c) => c.id === classId)) throw new ServiceError('NOT_FOUND', classId);
    assertClassInScope(actor, 'timetable.manage', classId);
    const data = parseOrThrow(timetableInputSchema, input);
    const canAssign = roleHas(actor.role, 'teaching.manage');
    return transact((t) => {
      const before = snapshot(t, classId);
      const stored = t.timetables.find((r) => r.classId === classId)?.lessons ?? [];
      const lessonNos = new Set(before.shift.periods.filter((p) => p.kind === 'LESSON').map((p) => p.no));
      data.lessons.forEach((lesson, index) => {
        if (!lessonNos.has(lesson.periodNo)) throw new ServiceError('VALIDATION', `lessons.${index}.periodNo: invalid period`);
      });
      // Tanlangan o'qituvchi — maktabning faol o'qituvchisi; sinf rahbari uchun — shu sinfda faol yuklamasi borlardan.
      const candidates = candidatesOf(t, classId);
      const invalid = data.lessons.flatMap((lesson, index) => {
        const staffId = lesson.teacherStaffId;
        if (typeof staffId !== 'string') return [];
        const staff = t.staff.find((s) => s.id === staffId && s.active && TEACHING_ROLES.includes(s.role));
        const allowed = staff && (canAssign || candidates.some((c) => c.staffId === staffId));
        return allowed ? [] : [`lessons.${index}.teacherStaffId: errors.form.invalidTeacher`];
      });
      if (invalid.length > 0) throw new ServiceError('VALIDATION', invalid.join('; '));
      const lessons = data.lessons.map((l): TimetableStoredLesson => {
        const base: TimetableStoredLesson = {
          weekday: l.weekday as TimetableWeekday,
          periodNo: l.periodNo,
          subject: l.subject,
          ...(l.room && { room: l.room }),
          ...(l.teacherName && { teacherName: l.teacherName }),
        };
        if (l.teacherStaffId === null) return base;
        if (typeof l.teacherStaffId === 'string') return { ...base, teacherPinned: true, teacherStaffId: l.teacherStaffId };
        // Eski mijoz (o'qituvchi yuborilmagan): qo'lda bog'lanish shu katakda qoladi, agar fan o'zgarmagan bo'lsa.
        const pin = stored.find((s) => s.teacherPinned && sameSlot(s, l) && normalizeText(s.subject) === normalizeText(l.subject));
        return pin ? { ...base, teacherPinned: true, teacherStaffId: pin.teacherStaffId ?? null } : base;
      });
      t.timetables = [...t.timetables.filter((r) => r.classId !== classId), { classId, lessons }];
      const className = t.classes.find((c) => c.id === classId)?.name ?? classId;
      writeAudit(t, actor, 'CLASSES', 'timetable.save', `${className} dars jadvali yangilandi (${lessons.length} dars)`, classId, before.lessons, lessons, {
        class: className,
        count: lessons.length,
      });
      const teachingSync = canAssign
        ? syncTeachingFromTimetable(
            t,
            actor,
            classId,
            // Yuklama faqat shu so'rovda aniq tanlangan o'qituvchidan (backend kabi; eski bog'lanish hisobga olinmaydi).
            data.lessons.map((l) => ({ subject: l.subject, teacherStaffId: typeof l.teacherStaffId === 'string' ? l.teacherStaffId : null })),
            clockToday(),
          )
        : { created: 0, ended: 0 };
      return { ...snapshot(t, classId), teachingSync };
    });
  },

  ...substitutionMethods,
};
