// «Sababli» arizalar — xodim tomoni (TZ U35): ro'yxat, qaror (tasdiq — 1 bosish; rad etish — sabab bilan) va «ma'lumotnoma
// ko'rildi» belgisi. Ruxsat — `attendance.correct` (sinf rahbari — o'z sinfi; admin — butun maktab; direktor, fan
// o'qituvchisi va navbatchi ko'rmaydi — rolida yo'q). Ota-ona izohini xodimlardan faqat shu sinf rahbari ko'radi.
// Telefonda ham, panelda ham. `covering` — P29 yo'qlamasi «Sababli» ni oldindan belgilash uchun.

import { Injectable } from '@nestjs/common';
import { AbsenceNoticeStatus, Prisma, SchoolAbsenceNotice } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { addDays, tashkentDay } from '../../common/time/tashkent';
import { assertCan, assertClassInScope, classScopeWhere, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { conflict, invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { coveringWhere } from './absence-notice-dates';
import { applyExcused } from './absence-notice-excused';
import { AbsenceNoticePushService } from './absence-notice-push.service';
import { StaffNoticeView, toStaffNoticeView } from './absence-notice-view';
import { absenceDecisionSchema, absenceNoticeQuerySchema } from './absence-notice.schemas';
import { classNames, staffNames, studentNames } from './attendance-lookups';
import { AttendanceClock } from './attendance-time';

const PERMISSION = 'attendance.correct';
/** Ro'yxat chegarasi (kutilayotganlar birinchi, keyin eng yangilari). */
export const ABSENCE_NOTICE_LIST_LIMIT = 500;
/** Telefonda: kutilayotganlar va so'nggi shuncha kun ichida tugagan arizalar (eskisi — panelda). */
export const MOBILE_RECENT_DAYS = 14;

/** P29 uchun: `date` kunini qamragan faol ariza. */
export interface CoveringNotice {
  id: string;
  studentId: string;
  status: AbsenceNoticeStatus;
  reason: SchoolAbsenceNotice['reason'];
  fromDate: string;
  toDate: string;
}

@Injectable()
export class AbsenceNoticesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
    private readonly pushes: AbsenceNoticePushService,
  ) {}

  async list(actor: SchoolActor, query: unknown): Promise<StaffNoticeView[]> {
    assertCan(actor, PERMISSION);
    const { status, classId } = parseOrThrow(absenceNoticeQuerySchema, query ?? {});
    if (classId) assertClassInScope(actor, PERMISSION, classId);
    const today = tashkentDay(this.clock.now());
    const rows = await this.prisma.schoolAbsenceNotice.findMany({
      where: {
        schoolId: actor.schoolId,
        ...classScopeWhere(actor, PERMISSION),
        ...(classId && { classId }),
        ...(status && { status }),
        ...(actor.channel === 'MOBILE' && { OR: [{ status: 'PENDING' }, { toDate: { gte: addDays(today, -MOBILE_RECENT_DAYS) } }] }),
      },
      // Postgres enum tartibi: PENDING → CONFIRMED → REJECTED.
      orderBy: [{ status: 'asc' }, { submittedAt: 'desc' }],
      take: ABSENCE_NOTICE_LIST_LIMIT,
    });
    return this.views(actor, rows);
  }

  /** Qaror: tasdiq — qamralgan o'quv kunlari (bugungacha) EXCUSED; rad etish — sabab shart. Parallel qarorda bittasi o'tadi. */
  async decide(actor: SchoolActor, id: string, input: unknown): Promise<StaffNoticeView> {
    assertCan(actor, PERMISSION);
    const { approve, rejectReason: reason } = parseOrThrow(absenceDecisionSchema, input ?? {});
    if (!approve && !reason) throw invalid('rejectReason: errors.form.required');
    const now = this.clock.now();
    const status: AbsenceNoticeStatus = approve ? 'CONFIRMED' : 'REJECTED';
    const notice = await this.prisma.$transaction(async (tx) => {
      const found = await this.findInScope(tx, actor, id);
      if (found.status !== 'PENDING') throw conflict(found.status);
      const cls = found.classId ? await tx.schoolClass.findUnique({ where: { id: found.classId }, select: { homeroomStaffId: true } }) : null;
      const { count } = await tx.schoolAbsenceNotice.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status,
          decidedAt: now,
          decidedByStaffId: actor.staffId,
          decidedByHomeroom: cls?.homeroomStaffId === actor.staffId,
          rejectReason: approve ? null : (reason ?? null),
        },
      });
      if (count === 0) throw conflict('decided');
      if (approve) await applyExcused(tx, found, tashkentDay(now), actor.staffId, now);
      await this.writeAudit(tx, actor, found, approve ? 'absenceNotice.confirm' : 'absenceNotice.reject');
      return tx.schoolAbsenceNotice.findUniqueOrThrow({ where: { id } });
    });
    await this.pushes.decided(notice);
    return this.one(actor, notice);
  }

  /** «Ma'lumotnoma ko'rildi» (qog'oz; rasm olinmaydi). Rad etilganga — 409; qayta bosish — o'zgarishsiz. */
  async markCertificate(actor: SchoolActor, id: string): Promise<StaffNoticeView> {
    assertCan(actor, PERMISSION);
    const now = this.clock.now();
    const notice = await this.prisma.$transaction(async (tx) => {
      const found = await this.findInScope(tx, actor, id);
      if (found.status === 'REJECTED') throw conflict(found.status);
      if (found.certificateSeenAt) return found;
      await tx.schoolAbsenceNotice.updateMany({
        where: { id, certificateSeenAt: null },
        data: { certificateSeenAt: now, certificateSeenByStaffId: actor.staffId },
      });
      await this.writeAudit(tx, actor, found, 'absenceNotice.certificate');
      return tx.schoolAbsenceNotice.findUniqueOrThrow({ where: { id } });
    });
    return this.one(actor, notice);
  }

  /** `date` kunini qamragan faol (PENDING / CONFIRMED) arizalar — P29 yo'qlamasi «Sababli» ni oldindan belgilaydi. */
  covering(schoolId: string, date: string, studentIds?: readonly string[]): Promise<CoveringNotice[]> {
    return this.prisma.schoolAbsenceNotice.findMany({
      where: { schoolId, ...coveringWhere(date), ...(studentIds && { studentId: { in: [...studentIds] } }) },
      select: { id: true, studentId: true, status: true, reason: true, fromDate: true, toDate: true },
    });
  }

  private async findInScope(tx: Prisma.TransactionClient, actor: SchoolActor, id: string) {
    const found = await tx.schoolAbsenceNotice.findFirst({ where: { id, schoolId: actor.schoolId } });
    if (!found) throw notFound(id);
    assertClassInScope(actor, PERMISSION, found.classId);
    return found;
  }

  private async writeAudit(
    tx: Prisma.TransactionClient,
    actor: SchoolActor,
    notice: SchoolAbsenceNotice,
    action: string,
  ): Promise<void> {
    const student = await tx.schoolStudent.findUnique({ where: { id: notice.studentId }, select: { firstName: true, lastName: true } });
    const name = student ? `${student.lastName} ${student.firstName}` : notice.studentId;
    const dates = notice.fromDate === notice.toDate ? notice.fromDate : `${notice.fromDate} — ${notice.toDate}`;
    // Izoh va rad etish sababi jurnalga yozilmaydi (shaxsiy ma'lumot).
    await this.audit.write(actor, { module: 'ATTENDANCE', action, summary: `${name} — ${dates}`, entityId: notice.id, params: { name, dates } }, tx);
  }

  private async one(actor: SchoolActor, row: SchoolAbsenceNotice): Promise<StaffNoticeView> {
    const [view] = await this.views(actor, [row]);
    return view!;
  }

  private async views(actor: SchoolActor, rows: SchoolAbsenceNotice[]): Promise<StaffNoticeView[]> {
    if (rows.length === 0) return [];
    const classIds = [...new Set(rows.flatMap((r) => (r.classId ? [r.classId] : [])))];
    const guardianIds = [...new Set(rows.flatMap((r) => (r.submittedByGuardianId ? [r.submittedByGuardianId] : [])))];
    const [students, classes, staff, guardians, homerooms] = await Promise.all([
      studentNames(this.prisma, actor.schoolId, rows.map((r) => r.studentId)),
      classNames(this.prisma, actor.schoolId, classIds),
      staffNames(this.prisma, actor.schoolId, rows.flatMap((r) => [r.decidedByStaffId, r.certificateSeenByStaffId])),
      this.prisma.schoolGuardian.findMany({ where: { id: { in: guardianIds }, schoolId: actor.schoolId }, select: { id: true, fullName: true } }),
      this.prisma.schoolClass.findMany({ where: { id: { in: classIds }, schoolId: actor.schoolId }, select: { id: true, homeroomStaffId: true } }),
    ]);
    const guardianName = new Map(guardians.map((g) => [g.id, g.fullName]));
    const homeroomOf = new Map(homerooms.map((c) => [c.id, c.homeroomStaffId]));
    const nameOf = (staffId: string | null) => (staffId ? (staff.get(staffId) ?? null) : null);
    return rows.map((row) =>
      toStaffNoticeView(row, {
        studentName: students.get(row.studentId) ?? '—',
        className: (row.classId && classes.get(row.classId)) || '',
        guardianName: row.submittedByGuardianId ? (guardianName.get(row.submittedByGuardianId) ?? null) : null,
        decidedByName: nameOf(row.decidedByStaffId),
        certificateSeenByName: nameOf(row.certificateSeenByStaffId),
        isHomeroom: Boolean(row.classId) && homeroomOf.get(row.classId!) === actor.staffId,
      }),
    );
  }
}
