// 1-dars yo'qlamasi (TZ U37–U40, P29a, Q02). Har sinfda kuniga bitta: 1-dars boshida oyna ochiladi va `rollCallWindowMinutes`
// (15–30, standart 20) dan keyin yopiladi. Yo'qlamani darsga bog'langan o'qituvchi (P16), bo'lmasa — sinf rahbari oladi
// (bo'lingan guruhli yoki o'qituvchisi aniqlanmagan dars ham); boshqa hech kim (`roll-call.lessons.ts`). Ro'yxat eshik
// ma'lumotidan oldindan to'ldiriladi, o'qituvchi faqat istisnolarni belgilaydi (U38).
// - AUTO: yo'qlama yo'q (ro'yxat bo'sh, tasdiq — 409);
// - SHADOW: yo'qlama faqat yoziladi — davomat va xabarlar o'zgarmaydi, «kelmadi»ni AUTO yuboradi (2 hafta o'lchov);
// - ROLLCALL: natija davomatga yoziladi (U39), «kelmadi» darhol; kirgan, lekin darsda yo'q — ziddiyat (sinf rahbariga).
//   «Kelmadi» cron'i tasdiqlanmagan sinfni oyna yopilguncha kutadi (U40, `attendance-absence.cron.ts`).
// 10 soniyalik «ortga qaytarish» — ilovada (yuborish 10 soniya kechiktiriladi).

import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { AttendanceStatus, Prisma, SchoolAbsenceMode, SchoolAttendanceConflict, SchoolRollCallOutcome } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { forbidden, invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { hhmmToMinutes } from '../school-mode/school-mode-time';
import { AttendanceConflictService } from './attendance-conflict.service';
import { isUniqueViolation } from './attendance-lookups';
import { AttendanceNotifyService, pushKeyForStatus } from './attendance-notify.service';
import { AttendanceClock, tashkentHhmm, tashkentMinute } from './attendance-time';
import { noticeKindFor, studentName } from './attendance-view';
import { attendanceSettingsSchema, rollCallConfirmSchema } from './attendance.schemas';
import { FirstLesson, firstLessonsOf } from './roll-call.lessons';
import { effectOf, finalOutcome, RollCallMark, RollCallStudent, windowState } from './roll-call.rules';

type Db = Prisma.TransactionClient | PrismaService;

/** Eshikdan kirish — karta, kiosk yoki QR (qo'lda belgilash emas). */
const DOOR_SOURCES = ['CARD', 'KIOSK', 'QR'] as const;

/** Cron «kelmadi»sini yo'qlama tuzatganda tarixda ko'rinadigan sabab. */
const UPGRADE_REASON = "1-dars yo'qlamasi";

interface StudentRow extends RollCallStudent {
  id: string;
  name: string;
}

interface Applied {
  rollCallId: string;
  /** Ota-onaga xabar ketadigan yangi / tuzatilgan holatlar. */
  notices: Array<{ studentId: string; status: AttendanceStatus }>;
  conflicts: SchoolAttendanceConflict[];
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
    // Oluvchi har doim shu sinflardan birida: bugungi o'rinbosarlik (P29c), darsning o'qituvchisi faol dars yuklamasidan
    // (P16 da yuklamasiz qo'lda bog'lash eskirgan hisoblanadi), aks holda — sinf rahbari.
    const substituting = await this.prisma.schoolSubstitution.findMany({ where: { schoolId: actor.schoolId, staffId: actor.staffId, date: day }, select: { classId: true } });
    const classIds = [...new Set([...actor.homeroomClassIds, ...actor.teachingClassIds, ...substituting.map((s) => s.classId)])];
    const lessons = (await firstLessonsOf(this.prisma, actor.schoolId, classIds, day)).filter((l) => l.takerId === actor.staffId);
    const taken = await this.prisma.schoolRollCall.findMany({ where: { classId: { in: lessons.map((l) => l.classId) }, date: day } });
    const takenBy = new Map(taken.map((r) => [r.classId, r]));
    const items = [];
    for (const lesson of lessons) {
      const done = takenBy.get(lesson.classId);
      if (!done && windowState(hhmmToMinutes(lesson.lessonStart), settings.rollCallWindowMinutes, minute) !== 'OPEN') continue;
      items.push(await this.view(actor.schoolId, lesson, day, settings.rollCallWindowMinutes, done?.id ?? null));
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
    const [lesson] = await firstLessonsOf(this.prisma, actor.schoolId, [input.classId], day);
    if (!lesson) throw notFound(input.classId);
    if (lesson.takerId !== actor.staffId) throw forbidden('rollCall.taker');
    const window = windowState(hhmmToMinutes(lesson.lessonStart), settings.rollCallWindowMinutes, tashkentMinute(now));
    if (window !== 'OPEN') throw rollCallError(window === 'BEFORE' ? 'ROLLCALL_NOT_OPEN' : 'ROLLCALL_CLOSED', 'Roll call window is not open');
    const marks = new Map<string, RollCallMark>(input.marks.map((m) => [m.studentId, m.mark]));

    const applied = await this.persist(actor, lesson, settings.absenceMode, day, now, marks);
    await this.afterConfirm(actor.schoolId, day, tashkentHhmm(now), applied);
    return this.view(actor.schoolId, lesson, day, settings.rollCallWindowMinutes, applied.rollCallId);
  }

  // ── Ichki ──────────────────────────────────────────────────────────

  private async settingsOf(schoolId: string, db: Db = this.prisma) {
    const school = await db.school.findUniqueOrThrow({
      where: { id: schoolId },
      select: { absenceMode: true, rollCallWindowMinutes: true, absenceModeChangedAt: true },
    });
    return { absenceMode: school.absenceMode, rollCallWindowMinutes: school.rollCallWindowMinutes, absenceModeChangedAt: school.absenceModeChangedAt };
  }

  /** Sinf o'quvchilari: eshikdan kirganmi va bugungi yozuv (holati, manbai). */
  private async students(db: Db, schoolId: string, classId: string, day: string): Promise<StudentRow[]> {
    const rows = await db.schoolStudent.findMany({
      where: { schoolId, classId, archived: false, enrolledAt: { lte: day } },
      select: { id: true, firstName: true, lastName: true, attendance: { where: { date: day }, select: { status: true, source: true } } },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    const entries = await db.schoolAttendanceEvent.findMany({
      where: { schoolId, date: day, kind: 'IN', source: { in: [...DOOR_SOURCES] }, studentId: { in: rows.map((r) => r.id) } },
      select: { studentId: true },
      distinct: ['studentId'],
    });
    const entered = new Set(entries.map((e) => e.studentId));
    return rows.map((r) => ({
      id: r.id,
      name: studentName(r),
      entered: entered.has(r.id),
      recordStatus: r.attendance[0]?.status ?? null,
      recordSource: r.attendance[0]?.source ?? null,
    }));
  }

  /**
   * Yo'qlama, natijalar va (ROLLCALL'da) davomat yozuvlari — bitta tranzaksiyada; ro'yxat ham shu yerda o'qiladi (eshikdan
   * kirish shu orada bo'lsa — natija haqiqiy holatga mos). Noto'g'ri belgi — 400, hech narsa yozilmaydi.
   */
  private async persist(
    actor: SchoolActor,
    lesson: FirstLesson,
    mode: SchoolAbsenceMode,
    day: string,
    now: Date,
    marks: ReadonlyMap<string, RollCallMark>,
  ): Promise<Applied> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const students = await this.students(tx, actor.schoolId, lesson.classId, day);
        const outcomes = resolveOutcomes(students, marks);
        const rollCall = await tx.schoolRollCall.create({
          data: { schoolId: actor.schoolId, classId: lesson.classId, date: day, periodNo: lesson.periodNo, lessonStart: lesson.lessonStart, mode, takenById: actor.staffId, takenAt: now },
        });
        await tx.schoolRollCallMark.createMany({
          data: students.map((s) => ({ rollCallId: rollCall.id, studentId: s.id, entered: s.entered, outcome: outcomes.get(s.id)! })),
        });
        const applied: Applied = { rollCallId: rollCall.id, notices: [], conflicts: [] };
        if (mode === 'ROLLCALL') {
          for (const s of students) await this.apply(tx, actor, lesson, day, now, s, outcomes.get(s.id)!, applied);
        }
        const absent = [...outcomes.values()].filter((o) => o === 'ABSENT').length;
        await this.audit.write(
          actor,
          {
            module: 'ATTENDANCE',
            action: 'rollCall.confirm',
            summary: `${lesson.className}: 1-dars yo'qlamasi${mode === 'SHADOW' ? ' (sinov)' : ''} — ${absent} ta kelmadi`,
            entityId: rollCall.id,
            params: { className: lesson.className, absent: String(absent), mode },
          },
          tx,
        );
        return applied;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw rollCallError('ROLLCALL_TAKEN', 'Roll call is already confirmed');
      throw error;
    }
  }

  /** Bitta o'quvchi natijasining davomatga ta'siri (U39). Parallel eshikdan kirish yozgan yozuv ustidan yozilmaydi. */
  private async apply(
    tx: Prisma.TransactionClient,
    actor: SchoolActor,
    lesson: FirstLesson,
    day: string,
    now: Date,
    s: StudentRow,
    outcome: SchoolRollCallOutcome,
    applied: Applied,
  ) {
    const effect = effectOf(s, outcome);
    if (effect.kind === 'CREATE') {
      const row = await tx.schoolAttendance.createMany({
        data: [{ schoolId: actor.schoolId, date: day, studentId: s.id, classId: lesson.classId, status: effect.status, source: 'MANUAL' }],
        skipDuplicates: true,
      });
      if (row.count === 1) applied.notices.push({ studentId: s.id, status: effect.status });
    } else if (effect.kind === 'UPGRADE') {
      const record = await tx.schoolAttendance.findUnique({ where: { studentId_date: { studentId: s.id, date: day } }, select: { id: true } });
      const updated = await tx.schoolAttendance.updateMany({
        where: { studentId: s.id, date: day, status: 'ABSENT', source: 'SYSTEM' },
        data: { status: effect.status, source: 'MANUAL' },
      });
      if (record && updated.count === 1) {
        await tx.schoolAttendanceCorrection.create({ data: { attendanceId: record.id, byStaffId: actor.staffId, from: 'ABSENT', to: effect.status, reason: UPGRADE_REASON } });
        applied.notices.push({ studentId: s.id, status: effect.status });
      }
    } else if (effect.kind === 'CONFLICT') {
      applied.conflicts.push(
        await this.conflicts.open(tx, { schoolId: actor.schoolId, studentId: s.id, classId: lesson.classId, date: day, kind: 'NOT_IN_CLASS', at: now, time: tashkentHhmm(now) }),
      );
    }
  }

  /** Ota-onalarga odatdagi davomat xabari (kelmadi — darhol), ziddiyatlar — sinf rahbariga. Xato tasdiqni buzmaydi. */
  private async afterConfirm(schoolId: string, day: string, time: string, applied: Applied) {
    for (const row of applied.notices) {
      const kind = noticeKindFor(row.status);
      const push = pushKeyForStatus(row.status);
      if (!kind || !push) continue;
      try {
        const sent = await this.notify.notifyAttendance({ schoolId, studentId: row.studentId, date: day, kind, push, time });
        if (sent > 0 && row.status === 'ABSENT') {
          await this.prisma.schoolAttendance.updateMany({ where: { studentId: row.studentId, date: day }, data: { parentNotified: true } });
        }
      } catch (error) {
        this.logger.warn(`yo'qlama: ota-ona xabari (${row.studentId}): ${String(error)}`);
      }
    }
    for (const c of applied.conflicts) await this.conflicts.notifyOpened(c);
  }

  private async view(schoolId: string, lesson: FirstLesson, day: string, windowMinutes: number, rollCallId: string | null) {
    const students = await this.students(this.prisma, schoolId, lesson.classId, day);
    const doorData = students.some((s) => s.entered);
    const marks = rollCallId
      ? new Map((await this.prisma.schoolRollCallMark.findMany({ where: { rollCallId } })).map((m) => [m.studentId, m.outcome]))
      : null;
    return {
      id: rollCallId,
      classId: lesson.classId,
      className: lesson.className,
      date: day,
      periodNo: lesson.periodNo,
      lessonStart: lesson.lessonStart,
      closesAt: closesAt(lesson.lessonStart, windowMinutes),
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

/** Har o'quvchining yakuniy natijasi; sinfda yo'q o'quvchi yoki noto'g'ri belgi — 400. */
function resolveOutcomes(students: readonly StudentRow[], marks: ReadonlyMap<string, RollCallMark>): Map<string, SchoolRollCallOutcome> {
  const ids = new Set(students.map((s) => s.id));
  for (const id of marks.keys()) if (!ids.has(id)) throw invalid(`marks: ${id}`);
  const doorData = students.some((s) => s.entered);
  const outcomes = new Map<string, SchoolRollCallOutcome>();
  for (const s of students) {
    const outcome = finalOutcome(s, doorData, marks.get(s.id));
    if (!outcome) throw invalid(`marks: ${s.id}`);
    outcomes.set(s.id, outcome);
  }
  return outcomes;
}

function rollCallError(code: string, message: string): ConflictException {
  return new ConflictException({ code, message });
}
