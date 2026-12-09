// 1-dars yo'qlamasi (TZ U37–U40, P29a, Q02). Har sinfda kuniga bitta: 1-dars boshida oyna ochiladi va `rollCallWindowMinutes`
// (15–30, standart 20) dan keyin yopiladi. Yo'qlamani darsga bog'langan o'qituvchi (P16), bo'lmasa — sinf rahbari oladi
// (bo'lingan guruhli yoki o'qituvchisi aniqlanmagan dars ham); boshqa hech kim. Ro'yxat eshik ma'lumotidan oldindan
// to'ldiriladi, o'qituvchi faqat istisnolarni belgilaydi (U38).
// - AUTO: yo'qlama yo'q (ro'yxat bo'sh, tasdiq — 409);
// - SHADOW: yo'qlama faqat yoziladi — davomat va xabarlar o'zgarmaydi, «kelmadi»ni AUTO yuboradi (2 hafta o'lchov);
// - ROLLCALL: natija davomatga yoziladi (U39), «kelmadi» darhol; kirgan, lekin darsda yo'q — ziddiyat (sinf rahbariga).
// 10 soniyalik «ortga qaytarish» — ilovada (yuborish 10 soniya kechiktiriladi).

import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { AttendanceStatus, Prisma, SchoolAbsenceMode, SchoolAttendanceConflict, SchoolRollCallOutcome } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { isoWeekday, tashkentDay } from '../../common/time/tashkent';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { forbidden, invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { hhmmToMinutes } from '../school-mode/school-mode-time';
import { resolveLessonTeacher } from '../timetable/lesson-teacher';
import { teachingCandidatesOf } from '../timetable/teaching-candidates';
import { lessonPeriods, parsePeriods } from '../timetable/timetable-rules';
import { dayOffOf } from '../timetable/timetable-view';
import { AttendanceConflictService } from './attendance-conflict.service';
import { isUniqueViolation } from './attendance-lookups';
import { AttendanceNotifyService, pushKeyForStatus } from './attendance-notify.service';
import { AttendanceClock, tashkentHhmm, tashkentMinute } from './attendance-time';
import { noticeKindFor, studentName } from './attendance-view';
import { attendanceSettingsSchema, rollCallConfirmSchema } from './attendance.schemas';
import { effectOf, finalOutcome, RollCallMark, RollCallStudent, windowState } from './roll-call.rules';

type Tx = Prisma.TransactionClient;

/** Eshikdan kirish — karta, kiosk yoki QR (qo'lda belgilash emas). */
const DOOR_SOURCES = ['CARD', 'KIOSK', 'QR'] as const;

interface ClassContext {
  classId: string;
  className: string;
  periodNo: number;
  lessonStart: string;
  takerId: string | null;
}

interface StudentRow extends RollCallStudent {
  id: string;
  name: string;
}

const closesAt = (start: string, minutes: number) => {
  const end = hhmmToMinutes(start) + minutes;
  return `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
};

@Injectable()
export class RollCallService {
  private readonly logger = new Logger(RollCallService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: AttendanceClock,
    private readonly audit: SchoolAuditService,
    private readonly notify: AttendanceNotifyService,
    private readonly conflicts: AttendanceConflictService,
  ) {}

  // ── Sozlama (panel, `settings.manage`) ──────────────────────────────

  async settings(actor: SchoolActor) {
    assertCan(actor, 'settings.manage');
    return this.settingsOf(actor.schoolId);
  }

  async updateSettings(actor: SchoolActor, body: unknown) {
    assertCan(actor, 'settings.manage');
    const input = parseOrThrow(attendanceSettingsSchema, body ?? {});
    return this.prisma.$transaction(async (tx) => {
      const before = await this.settingsOf(actor.schoolId, tx);
      const changed = before.absenceMode !== input.absenceMode;
      await tx.school.update({
        where: { id: actor.schoolId },
        data: { ...input, ...(changed && { absenceModeChangedAt: this.clock.now() }) },
      });
      const after = await this.settingsOf(actor.schoolId, tx);
      await this.audit.write(
        actor,
        {
          module: 'SETTINGS',
          action: 'attendance.settings',
          summary: `Davomat: «kelmadi» — ${after.absenceMode}, yo'qlama oynasi ${after.rollCallWindowMinutes} daqiqa`,
          entityId: actor.schoolId,
          before,
          after,
          params: { mode: after.absenceMode, window: String(after.rollCallWindowMinutes) },
        },
        tx,
      );
      return after;
    });
  }

  // ── Telefon va panel: o'z yo'qlamalari ──────────────────────────────

  /** Hozir menga tegishli yo'qlamalar: oyna ochiq yoki bugun tasdiqlangan. AUTO rejimida — bo'sh. */
  async current(actor: SchoolActor) {
    const settings = await this.settingsOf(actor.schoolId);
    if (settings.absenceMode === 'AUTO') return { ...settings, items: [] };
    const now = this.clock.now();
    const day = tashkentDay(now);
    const minute = tashkentMinute(now);
    const classIds = [...new Set([...actor.homeroomClassIds, ...actor.teachingClassIds])];
    const contexts = (await this.contexts(actor.schoolId, classIds, day)).filter((c) => c.takerId === actor.staffId);
    const taken = await this.prisma.schoolRollCall.findMany({ where: { classId: { in: contexts.map((c) => c.classId) }, date: day } });
    const takenBy = new Map(taken.map((r) => [r.classId, r]));
    const items = [];
    for (const ctx of contexts) {
      const done = takenBy.get(ctx.classId);
      if (!done && windowState(hhmmToMinutes(ctx.lessonStart), settings.rollCallWindowMinutes, minute) !== 'OPEN') continue;
      items.push(await this.view(actor.schoolId, ctx, day, settings.rollCallWindowMinutes, done?.id ?? null));
    }
    return { ...settings, items };
  }

  /** Yo'qlamani tasdiqlash: faqat oluvchi, oyna ochiq paytda, sinfga kuniga bir marta (ikkinchisi — 409). */
  async confirm(actor: SchoolActor, body: unknown) {
    const input = parseOrThrow(rollCallConfirmSchema, body ?? {});
    const settings = await this.settingsOf(actor.schoolId);
    if (settings.absenceMode === 'AUTO') throw rollCallError('ROLLCALL_OFF', 'Roll call is not enabled in this school');
    const now = this.clock.now();
    const day = tashkentDay(now);
    const [ctx] = await this.contexts(actor.schoolId, [input.classId], day);
    if (!ctx) throw notFound(input.classId);
    if (ctx.takerId !== actor.staffId) throw forbidden('rollCall.taker');
    const window = windowState(hhmmToMinutes(ctx.lessonStart), settings.rollCallWindowMinutes, tashkentMinute(now));
    if (window !== 'OPEN') throw rollCallError(window === 'BEFORE' ? 'ROLLCALL_NOT_OPEN' : 'ROLLCALL_CLOSED', 'Roll call window is not open');

    const students = await this.students(actor.schoolId, ctx.classId, day);
    const byId = new Map(students.map((s) => [s.id, s]));
    const marks = new Map<string, RollCallMark>(input.marks.map((m) => [m.studentId, m.mark]));
    for (const id of marks.keys()) if (!byId.has(id)) throw invalid(`marks: ${id}`);
    const doorData = students.some((s) => s.entered);
    const outcomes = new Map<string, SchoolRollCallOutcome>();
    for (const s of students) {
      const outcome = finalOutcome(s, doorData, marks.get(s.id));
      if (!outcome) throw invalid(`marks: ${s.id}`);
      outcomes.set(s.id, outcome);
    }

    const applied = await this.persist(actor, ctx, settings.absenceMode, day, now, students, outcomes);
    await this.afterConfirm(actor.schoolId, day, tashkentHhmm(now), applied);
    return this.view(actor.schoolId, ctx, day, settings.rollCallWindowMinutes, applied.rollCallId);
  }

  // ── Ichki ──────────────────────────────────────────────────────────

  private async settingsOf(schoolId: string, db: Tx | PrismaService = this.prisma) {
    const school = await db.school.findUniqueOrThrow({
      where: { id: schoolId },
      select: { absenceMode: true, rollCallWindowMinutes: true, absenceModeChangedAt: true },
    });
    return { absenceMode: school.absenceMode, rollCallWindowMinutes: school.rollCallWindowMinutes, absenceModeChangedAt: school.absenceModeChangedAt };
  }

  /** Sinflarning bugungi 1-darsi va yo'qlama oluvchisi; darssiz / dam olish kunidagi sinf — ro'yxatda yo'q. */
  private async contexts(schoolId: string, classIds: readonly string[], day: string): Promise<ClassContext[]> {
    if (classIds.length === 0) return [];
    const [classes, lessons, holidays, candidates] = await Promise.all([
      this.prisma.schoolClass.findMany({
        where: { schoolId, id: { in: [...classIds] } },
        select: { id: true, name: true, homeroomStaffId: true, shift: true },
      }),
      this.prisma.schoolTimetableLesson.findMany({
        where: { schoolId, classId: { in: [...classIds] }, weekday: isoWeekday(day) },
        orderBy: { periodNo: 'asc' },
      }),
      this.prisma.schoolHoliday.findMany({ where: { schoolId, date: day }, select: { date: true, name: true } }),
      teachingCandidatesOf(this.prisma, schoolId, classIds, day),
    ]);
    const holidayMap = new Map(holidays.map((h) => [h.date, h.name]));
    const result: ClassContext[] = [];
    for (const cls of classes) {
      if (!cls.shift || dayOffOf(day, cls.shift, holidayMap)) continue;
      const periods = lessonPeriods(parsePeriods(cls.shift.periods));
      const first = lessons
        .filter((l) => l.classId === cls.id)
        .map((l) => ({ lesson: l, period: periods.find((p) => p.no === l.periodNo) }))
        .find((x) => x.period);
      if (!first?.period) continue;
      const teacher = resolveLessonTeacher(first.lesson, candidates.get(cls.id) ?? [])?.staffId ?? null;
      result.push({ classId: cls.id, className: cls.name, periodNo: first.lesson.periodNo, lessonStart: first.period.start, takerId: teacher ?? cls.homeroomStaffId });
    }
    return result;
  }

  /** Sinf o'quvchilari: eshikdan kirganmi va bugungi yozuv holati. */
  private async students(schoolId: string, classId: string, day: string): Promise<StudentRow[]> {
    const rows = await this.prisma.schoolStudent.findMany({
      where: { schoolId, classId, archived: false, enrolledAt: { lte: day } },
      select: { id: true, firstName: true, lastName: true, attendance: { where: { date: day }, select: { status: true } } },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    const entries = await this.prisma.schoolAttendanceEvent.findMany({
      where: { schoolId, date: day, kind: 'IN', source: { in: [...DOOR_SOURCES] }, studentId: { in: rows.map((r) => r.id) } },
      select: { studentId: true },
      distinct: ['studentId'],
    });
    const entered = new Set(entries.map((e) => e.studentId));
    return rows.map((r) => ({ id: r.id, name: studentName(r), entered: entered.has(r.id), recordStatus: r.attendance[0]?.status ?? null }));
  }

  /** Yo'qlama va natijalar bitta tranzaksiyada; ROLLCALL'da — davomat yozuvlari va ziddiyatlar ham. */
  private async persist(
    actor: SchoolActor,
    ctx: ClassContext,
    mode: SchoolAbsenceMode,
    day: string,
    now: Date,
    students: readonly StudentRow[],
    outcomes: ReadonlyMap<string, SchoolRollCallOutcome>,
  ): Promise<{ rollCallId: string; created: Array<{ studentId: string; status: AttendanceStatus }>; conflicts: SchoolAttendanceConflict[] }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const rollCall = await tx.schoolRollCall.create({
          data: { schoolId: actor.schoolId, classId: ctx.classId, date: day, periodNo: ctx.periodNo, lessonStart: ctx.lessonStart, mode, takenById: actor.staffId, takenAt: now },
        });
        await tx.schoolRollCallMark.createMany({
          data: students.map((s) => ({ rollCallId: rollCall.id, studentId: s.id, entered: s.entered, outcome: outcomes.get(s.id)! })),
        });
        const created: Array<{ studentId: string; status: AttendanceStatus }> = [];
        const conflicts: SchoolAttendanceConflict[] = [];
        if (mode === 'ROLLCALL') {
          for (const s of students) {
            const effect = effectOf(s, outcomes.get(s.id)!);
            if (effect.kind === 'CREATE') {
              const row = await tx.schoolAttendance.createMany({
                data: [{ schoolId: actor.schoolId, date: day, studentId: s.id, classId: ctx.classId, status: effect.status, source: 'MANUAL' }],
                skipDuplicates: true,
              });
              // Parallel eshikdan kirish yozgan bo'lsa — o'sha yozuv qoladi.
              if (row.count === 1) created.push({ studentId: s.id, status: effect.status });
            } else if (effect.kind === 'CONFLICT') {
              conflicts.push(
                await this.conflicts.open(tx, { schoolId: actor.schoolId, studentId: s.id, classId: ctx.classId, date: day, kind: 'NOT_IN_CLASS', at: now, time: tashkentHhmm(now) }),
              );
            }
          }
        }
        const absent = [...outcomes.values()].filter((o) => o === 'ABSENT').length;
        await this.audit.write(
          actor,
          {
            module: 'ATTENDANCE',
            action: 'rollCall.confirm',
            summary: `${ctx.className}: 1-dars yo'qlamasi${mode === 'SHADOW' ? ' (sinov)' : ''} — ${absent} ta kelmadi`,
            entityId: rollCall.id,
            params: { className: ctx.className, absent: String(absent), mode },
          },
          tx,
        );
        return { rollCallId: rollCall.id, created, conflicts };
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw rollCallError('ROLLCALL_TAKEN', 'Roll call is already confirmed');
      throw error;
    }
  }

  /** Ota-onalarga odatdagi davomat xabari (kelmadi — darhol), ziddiyatlar — sinf rahbariga. Xato tasdiqni buzmaydi. */
  private async afterConfirm(
    schoolId: string,
    day: string,
    time: string,
    applied: { created: Array<{ studentId: string; status: AttendanceStatus }>; conflicts: SchoolAttendanceConflict[] },
  ) {
    for (const row of applied.created) {
      const kind = noticeKindFor(row.status);
      const push = pushKeyForStatus(row.status);
      if (!kind || !push) continue;
      const sent = await this.notify.notifyAttendance({ schoolId, studentId: row.studentId, date: day, kind, push, time });
      if (sent > 0 && row.status === 'ABSENT') {
        await this.prisma.schoolAttendance.updateMany({ where: { studentId: row.studentId, date: day }, data: { parentNotified: true } });
      }
    }
    for (const c of applied.conflicts) await this.conflicts.notifyOpened(c);
  }

  private async view(schoolId: string, ctx: ClassContext, day: string, windowMinutes: number, rollCallId: string | null) {
    const students = await this.students(schoolId, ctx.classId, day);
    const doorData = students.some((s) => s.entered);
    const marks = rollCallId
      ? new Map((await this.prisma.schoolRollCallMark.findMany({ where: { rollCallId } })).map((m) => [m.studentId, m.outcome]))
      : null;
    return {
      id: rollCallId,
      classId: ctx.classId,
      className: ctx.className,
      date: day,
      periodNo: ctx.periodNo,
      lessonStart: ctx.lessonStart,
      closesAt: closesAt(ctx.lessonStart, windowMinutes),
      status: rollCallId ? ('CONFIRMED' as const) : ('OPEN' as const),
      doorData,
      students: students.map((s) => ({
        id: s.id,
        name: s.name,
        entered: s.entered,
        recordStatus: s.recordStatus,
        outcome: marks?.get(s.id) ?? finalOutcome(s, doorData, undefined),
      })),
    };
  }
}

function rollCallError(code: string, message: string): ConflictException {
  return new ConflictException({ code, message });
}
