// Davomat ziddiyatlari navbati (TZ U31): karta yozuvi xodim qaroriga zid kelgan holatlar — «Sababli» (EXCUSED) yoki xodim
// «Kelmadi» qo'ygan o'quvchi kartani tegizdi, dars vaqtida maktabdan chiqib ketdi. Yozuv hech qachon jimgina ustidan
// yozilmaydi: ziddiyat ochiladi va sinf rahbariga push (ziddiyat — NOW, chiqib ketish — NEXT_BREAK). Sinf rahbari 1–2
// bosishda hal qiladi: «tasdiqlash» yoki holatni tuzatish (odatdagi tuzatish — sabab, tarix, ota-ona xabari). O'quvchi
// qaytib kirsa — chiqib ketish ziddiyati o'zi yopiladi va hali yuborilmagan push bekor qilinadi.

import { Injectable, Logger } from '@nestjs/common';
import { Prisma, SchoolAttendanceConflict, SchoolAttendanceConflictKind } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { assertCan, assertClassInScope, classScopeWhere, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { conflict, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { StaffPushQueueService } from '../staff-notify/staff-push-queue.service';
import { classNames, homeroomStaffOf, studentNames } from './attendance-lookups';
import { AttendanceMarkingService } from './attendance-marking.service';
import { AttendanceClock } from './attendance-time';
import { recordInclude, toRecordView } from './attendance-view';
import { conflictQuerySchema, conflictResolveSchema } from './attendance.schemas';

type Tx = Prisma.TransactionClient;

export interface ConflictInput {
  schoolId: string;
  studentId: string;
  classId: string | null;
  date: string;
  kind: SchoolAttendanceConflictKind;
  at: Date;
  time: string;
}

/** Ochiq ziddiyatlar ro'yxati chegarasi (bir kun, doiradagi sinflar). */
const LIST_LIMIT = 200;

const dedupeKey = (id: string) => `ATTENDANCE_CONFLICT:${id}`;

/** Sinf rahbari tuzatganda sabab bermasa — ziddiyatdan (tarixda nima bo'lgani ko'rinsin). */
const DEFAULT_REASON: Record<SchoolAttendanceConflictKind, (time: string) => string> = {
  EXCUSED_ARRIVAL: (time) => `Ziddiyat: «Sababli», lekin ${time} da keldi`,
  ABSENT_ARRIVAL: (time) => `Ziddiyat: «Kelmadi», lekin ${time} da keldi`,
  STEPPED_OUT: (time) => `Ziddiyat: ${time} da maktabdan chiqib ketdi`,
  NOT_IN_CLASS: (time) => `Ziddiyat: maktabga kirgan, lekin ${time} dagi 1-dars yo'qlamasida darsda yo'q`,
};

export function toConflictView(c: SchoolAttendanceConflict) {
  return {
    id: c.id,
    kind: c.kind,
    studentId: c.studentId,
    classId: c.classId ?? '',
    date: c.date,
    time: c.time,
    at: c.at.toISOString(),
    status: c.status,
    resolution: c.resolution,
    resolvedByStaffId: c.resolvedByStaffId,
    resolvedAt: c.resolvedAt?.toISOString() ?? null,
    // «Darsda yo'q» (Q03): ota-onaga xabar ketgan payt — ilova taxmin qilmasin (`null` — hali ketmagan).
    parentNotifiedAt: c.parentNotifiedAt?.toISOString() ?? null,
  };
}

@Injectable()
export class AttendanceConflictService {
  private readonly logger = new Logger(AttendanceConflictService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
    private readonly queue: StaffPushQueueService,
    private readonly marking: AttendanceMarkingService,
  ) {}

  /** Yozuv bilan bir tranzaksiyada ochiladi; push — tranzaksiyadan keyin `notifyOpened`. */
  open(tx: Tx, input: ConflictInput): Promise<SchoolAttendanceConflict> {
    return tx.schoolAttendanceConflict.create({ data: input });
  }

  /** O'quvchi qaytib kirdi — bugungi ochiq «chiqib ketdi» ziddiyatlari tizim tomonidan yopiladi. */
  async closeReturned(tx: Tx, studentId: string, date: string, now: Date): Promise<SchoolAttendanceConflict[]> {
    const open = await tx.schoolAttendanceConflict.findMany({ where: { studentId, date, kind: 'STEPPED_OUT', status: 'OPEN' } });
    if (open.length === 0) return [];
    await tx.schoolAttendanceConflict.updateMany({
      where: { id: { in: open.map((c) => c.id) }, status: 'OPEN' },
      data: { status: 'RESOLVED', resolution: 'RETURNED', resolvedAt: now },
    });
    return open;
  }

  /** Sinf rahbariga push (rahbarsiz sinf — yo'q; ziddiyat panelda baribir ko'rinadi). Xato kirishni buzmaydi. */
  async notifyOpened(c: SchoolAttendanceConflict): Promise<void> {
    try {
      const homeroom = await homeroomStaffOf(this.prisma, c.classId);
      if (!homeroom) return;
      const steppedOut = c.kind === 'STEPPED_OUT';
      await this.queue.enqueue({
        schoolId: c.schoolId,
        staffId: homeroom,
        kind: steppedOut ? 'STEPPED_OUT' : 'ATTENDANCE_CONFLICT',
        urgency: steppedOut ? 'NEXT_BREAK' : 'NOW',
        classId: c.classId,
        dedupeKey: dedupeKey(c.id),
        data: { conflictId: c.id },
      });
    } catch (err) {
      this.logger.warn(`ziddiyat pushi navbatga qo'yilmadi (${c.id}): ${String(err)}`);
    }
  }

  /** Hal qilingan ziddiyatning hali yuborilmagan pushi kerak emas. */
  async cancelPushes(conflicts: readonly SchoolAttendanceConflict[]): Promise<void> {
    for (const c of conflicts) {
      try {
        const homeroom = await homeroomStaffOf(this.prisma, c.classId);
        if (homeroom) await this.queue.cancel({ staffId: homeroom, dedupeKey: dedupeKey(c.id) });
      } catch (err) {
        this.logger.warn(`ziddiyat pushini bekor qilish (${c.id}): ${String(err)}`);
      }
    }
  }

  /** Bugungi ochiq ziddiyatlar (eng eskisi birinchi) — joriy yozuv bilan. */
  async list(actor: SchoolActor, query: unknown) {
    assertCan(actor, 'attendance.correct');
    const { classId } = parseOrThrow(conflictQuerySchema, query ?? {});
    if (classId) assertClassInScope(actor, 'attendance.correct', classId);
    const today = tashkentDay(this.clock.now());
    const rows = await this.prisma.schoolAttendanceConflict.findMany({
      where: { schoolId: actor.schoolId, date: today, status: 'OPEN', ...classScopeWhere(actor, 'attendance.correct'), ...(classId && { classId }) },
      orderBy: { at: 'asc' },
      take: LIST_LIMIT,
    });
    const studentIds = rows.map((c) => c.studentId);
    const [names, classes, records] = await Promise.all([
      studentNames(this.prisma, actor.schoolId, studentIds),
      classNames(this.prisma, actor.schoolId, rows.map((c) => c.classId)),
      this.prisma.schoolAttendance.findMany({ where: { schoolId: actor.schoolId, date: today, studentId: { in: studentIds } }, include: recordInclude }),
    ]);
    const recordOf = new Map(records.map((r) => [r.studentId, r]));
    return rows.map((c) => {
      const record = recordOf.get(c.studentId);
      return {
        ...toConflictView(c),
        studentName: names.get(c.studentId) ?? '—',
        className: (c.classId && classes.get(c.classId)) || '',
        record: record ? toRecordView(record) : null,
      };
    });
  }

  /**
   * Hal qilish: avval ziddiyat «olinadi» (parallel ikkinchi bosish — 409), keyin kerak bo'lsa yozuv odatdagi tuzatish bilan
   * o'zgartiriladi; tuzatish rad etilsa — ziddiyat qayta ochiladi.
   */
  async resolve(actor: SchoolActor, id: string, input: unknown) {
    assertCan(actor, 'attendance.correct');
    const data = parseOrThrow(conflictResolveSchema, input ?? {});
    const found = await this.prisma.schoolAttendanceConflict.findFirst({ where: { id, schoolId: actor.schoolId } });
    if (!found) throw notFound(id);
    assertClassInScope(actor, 'attendance.correct', found.classId);
    if (found.status !== 'OPEN') throw conflict(found.status);
    const record = await this.prisma.schoolAttendance.findUnique({ where: { studentId_date: { studentId: found.studentId, date: found.date } } });
    const changes = data.status !== undefined && data.status !== record?.status;
    const now = this.clock.now();
    const { count } = await this.prisma.schoolAttendanceConflict.updateMany({
      where: { id, status: 'OPEN' },
      data: { status: 'RESOLVED', resolution: changes ? 'CHANGED' : 'CONFIRMED', resolvedByStaffId: actor.staffId, resolvedAt: now },
    });
    if (count === 0) throw conflict('RESOLVED');
    if (changes) {
      try {
        await this.marking.correct(actor, {
          studentId: found.studentId,
          date: found.date,
          status: data.status,
          reason: data.reason || DEFAULT_REASON[found.kind](found.time),
        });
      } catch (err) {
        await this.prisma.schoolAttendanceConflict.update({
          where: { id },
          data: { status: 'OPEN', resolution: null, resolvedByStaffId: null, resolvedAt: null },
        });
        throw err;
      }
    }
    await this.audit.write(actor, {
      module: 'ATTENDANCE',
      action: 'attendance.conflictResolve',
      summary: `${found.kind} ${found.time}${changes ? ` → ${data.status}` : ''}`,
      entityId: found.id,
      params: { kind: found.kind, time: found.time, ...(changes && { status: data.status }) },
    });
    await this.cancelPushes([found]);
    return toConflictView(await this.prisma.schoolAttendanceConflict.findUniqueOrThrow({ where: { id } }));
  }
}
