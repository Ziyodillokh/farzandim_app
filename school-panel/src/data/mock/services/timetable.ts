import type {
  ClassTimetable,
  LessonTeacherInput,
  TimetableInput,
  TimetableLessonView,
  TimetableStoredLesson,
  TimetableTeacherOption,
  TimetableWeekday,
} from '@/data/contracts';
import { ServiceError } from '@/data/contracts';
import { lessonTeacherInputSchema, timetableInputSchema } from '@/data/schemas/timetable';
import { parseOrThrow } from '@/data/schemas/validate';
import { clockToday } from '../clock';
import { assertCan, assertClassInScope, currentActor, latency, writeAudit } from '../context';
import { getTables, transact } from '../db';
import { normalizeText, resolveLessonTeacher, type TeachingCandidate } from '../lesson-teacher';
import type { Tables } from '../tables';
import { isTeachingActive } from '../teaching';
import { substitutionMethods } from './timetable-substitutions';

/**
 * Sinf dars jadvali. Ko'rish — `classes.view` (sinf rahbari/o'qituvchi: faqat o'z sinfi),
 * tahrirlash — `timetable.manage` (direktor/admin: butun maktab, sinf rahbari: o'z sinfi).
 * `PUT` haftani to'liq almashtiradi; kun/davr noto'g'ri yoki takror bo'lsa — VALIDATION.
 * Darsning o'qituvchisi (TZ P16, backend bilan bir xil): o'qishda faol dars yuklamalaridan aniqlanadi; `teaching.manage`
 * egasi qo'lda bog'laydi (`pinTeacher`) — bog'lanish haftalik saqlashda shu katakda (fan o'zgarmasa) qoladi.
 * Dars o'rinbosarlari (TZ U37) — `timetable-substitutions.ts`.
 */

/** Mock darsining id'si — sinf va katakdan (backend'da — qator id'si). */
const LESSON_ID_PREFIX = 'ttl';
const lessonIdOf = (classId: string, l: { weekday: number; periodNo: number }) => `${LESSON_ID_PREFIX}~${classId}~${l.weekday}~${l.periodNo}`;

function parseLessonId(lessonId: string): { classId: string; weekday: number; periodNo: number } | null {
  const [prefix, classId, weekday, periodNo, ...rest] = lessonId.split('~');
  if (prefix !== LESSON_ID_PREFIX || !classId || rest.length > 0) return null;
  const day = Number(weekday);
  const no = Number(periodNo);
  return Number.isInteger(day) && Number.isInteger(no) ? { classId, weekday: day, periodNo: no } : null;
}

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

  async save(classId: string, input: TimetableInput): Promise<ClassTimetable> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'timetable.manage');
    if (!getTables().classes.some((c) => c.id === classId)) throw new ServiceError('NOT_FOUND', classId);
    assertClassInScope(actor, 'timetable.manage', classId);
    const data = parseOrThrow(timetableInputSchema, input);
    return transact((t) => {
      const before = snapshot(t, classId);
      const stored = t.timetables.find((r) => r.classId === classId)?.lessons ?? [];
      const lessonNos = new Set(before.shift.periods.filter((p) => p.kind === 'LESSON').map((p) => p.no));
      data.lessons.forEach((lesson, index) => {
        if (!lessonNos.has(lesson.periodNo)) throw new ServiceError('VALIDATION', `lessons.${index}.periodNo: invalid period`);
      });
      const lessons = data.lessons.map((l): TimetableStoredLesson => {
        // Qo'lda bog'lanish shu katakda qoladi, agar fan o'zgarmagan bo'lsa.
        const pin = stored.find((s) => s.teacherPinned && sameSlot(s, l) && normalizeText(s.subject) === normalizeText(l.subject));
        return {
          weekday: l.weekday as TimetableWeekday,
          periodNo: l.periodNo,
          subject: l.subject,
          ...(l.room && { room: l.room }),
          ...(l.teacherName && { teacherName: l.teacherName }),
          ...(pin && { teacherPinned: true, teacherStaffId: pin.teacherStaffId ?? null }),
        };
      });
      t.timetables = [...t.timetables.filter((r) => r.classId !== classId), { classId, lessons }];
      const className = t.classes.find((c) => c.id === classId)?.name ?? classId;
      writeAudit(t, actor, 'CLASSES', 'timetable.save', `${className} dars jadvali yangilandi (${lessons.length} dars)`, classId, before.lessons, lessons, {
        class: className,
        count: lessons.length,
      });
      return snapshot(t, classId);
    });
  },

  /** Darsning o'qituvchisi (`teaching.manage`): qo'lda bog'lash, «o'qituvchisiz» yoki avtomatikka qaytarish. Darhol saqlanadi. */
  async pinTeacher(lessonId: string, input: LessonTeacherInput): Promise<TimetableLessonView> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'teaching.manage');
    const ref = parseLessonId(lessonId);
    const exists = ref && getTables().timetables.some((r) => r.classId === ref.classId && r.lessons.some((l) => sameSlot(l, ref)));
    if (!ref || !exists) throw new ServiceError('NOT_FOUND', lessonId);
    assertClassInScope(actor, 'teaching.manage', ref.classId);
    const data = parseOrThrow(lessonTeacherInputSchema, input);
    return transact((t) => {
      const record = t.timetables.find((r) => r.classId === ref.classId);
      const lesson = record?.lessons.find((l) => sameSlot(l, ref));
      if (!record || !lesson) throw new ServiceError('NOT_FOUND', lessonId);
      const candidates = candidatesOf(t, ref.classId);
      const staffId = data.mode === 'PINNED' ? data.staffId : null;
      if (staffId !== null && !candidates.some((c) => c.staffId === staffId)) {
        throw new ServiceError('CONFLICT', 'timetable.teacher: staff has no active teaching assignment in this class');
      }
      const updated: TimetableStoredLesson = { ...lesson, teacherPinned: data.mode === 'PINNED', teacherStaffId: staffId };
      t.timetables = t.timetables.map((r) => (r === record ? { ...r, lessons: r.lessons.map((l) => (l === lesson ? updated : l)) } : r));
      const className = t.classes.find((c) => c.id === ref.classId)?.name ?? ref.classId;
      const teacherName = staffId ? candidates.find((c) => c.staffId === staffId)?.fullName : undefined;
      const summary =
        data.mode === 'AUTO' ? `${className}: dars o'qituvchisi avtomatik tanlovga qaytarildi` : `${className}: dars o'qituvchisi — ${teacherName ?? "yo'q"}`;
      writeAudit(t, actor, 'CLASSES', 'timetable.teacher', summary, lessonId, lesson, updated, { name: className, weekday: lesson.weekday, periodNo: lesson.periodNo });
      return lessonView(ref.classId, updated, candidates);
    });
  },

  ...substitutionMethods,
};
