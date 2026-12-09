// Erta ketish (panel `earlyExits`, `createEarlyExit`, `decideEarlyExit`):
// xodim yoki ota-ona (Parvoz Parents) so'raydi, xodim qaror qiladi. Tasdiq
// (bugun) — o'quvchi "erta ketdi" deb belgilanadi; qaror ota-onaga push qilinadi.

import { Injectable } from '@nestjs/common';
import { EarlyExitStatus } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { actorCan, assertCan, assertClassInScope, classScopeWhere, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { conflict, forbidden, invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { SchoolModeSyncService } from '../school-mode/school-mode-sync.service';
import { AttendanceEarlyExitPushService } from './attendance-early-exit-push.service';
import { classNames, staffNames, studentNames } from './attendance-lookups';
import { AttendanceNotifyService } from './attendance-notify.service';
import { AttendanceClock } from './attendance-time';
import { studentName, toEarlyExitView } from './attendance-view';
import { decisionSchema, earlyExitInputSchema, earlyExitQuerySchema } from './attendance.schemas';

/** Ro'yxat chegarasi (eng yangilari). */
export const EARLY_EXIT_LIST_LIMIT = 500;

@Injectable()
export class AttendanceEarlyExitService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
    private readonly notify: AttendanceNotifyService,
    private readonly schoolMode: SchoolModeSyncService,
    private readonly pushes: AttendanceEarlyExitPushService,
  ) {}

  /**
   * Tarix ruxsati bo'lmasa (navbatchi) — faqat bugungilar. Ilovada (TZ U32) — faqat bugungilar va faqat erta ketishni hal
   * qiladigan sinf rahbari sinflari (fan o'qituvchisi telefonda boshqa oilaning sababini ko'rmaydi).
   */
  async list(actor: SchoolActor, query: unknown) {
    const mobile = actor.channel === 'MOBILE';
    const permission = mobile ? 'attendance.earlyExit' : 'attendance.view';
    assertCan(actor, permission);
    const { status, classId } = parseOrThrow(earlyExitQuerySchema, query ?? {});
    if (classId) assertClassInScope(actor, permission, classId);
    const onlyToday = mobile || !actorCan(actor, 'attendance.history');
    const rows = await this.prisma.schoolEarlyExit.findMany({
      where: {
        schoolId: actor.schoolId,
        ...classScopeWhere(actor, permission),
        ...(classId && { classId }),
        ...(status && { status }),
        ...(onlyToday && { date: tashkentDay(this.clock.now()) }),
      },
      orderBy: { requestedAt: 'desc' },
      take: EARLY_EXIT_LIST_LIMIT,
    });
    const [names, classes, staff] = await Promise.all([
      studentNames(this.prisma, actor.schoolId, rows.map((e) => e.studentId)),
      classNames(this.prisma, actor.schoolId, rows.map((e) => e.classId)),
      staffNames(this.prisma, actor.schoolId, rows.map((e) => e.decidedByStaffId)),
    ]);
    return rows.map((e) => ({
      ...toEarlyExitView(e),
      studentName: names.get(e.studentId) ?? '—',
      className: (e.classId && classes.get(e.classId)) || '',
      decidedByName: e.decidedByStaffId ? (staff.get(e.decidedByStaffId) ?? null) : null,
    }));
  }

  async create(actor: SchoolActor, input: unknown) {
    assertCan(actor, 'attendance.earlyExit');
    const data = parseOrThrow(earlyExitInputSchema, input);
    const now = this.clock.now();
    const request = await this.prisma.$transaction(async (tx) => {
      const student = await tx.schoolStudent.findFirst({ where: { id: data.studentId, schoolId: actor.schoolId } });
      if (!student) throw notFound(data.studentId);
      assertClassInScope(actor, 'attendance.earlyExit', student.classId);
      const request = await tx.schoolEarlyExit.create({
        data: {
          schoolId: actor.schoolId,
          studentId: student.id,
          classId: student.classId,
          date: tashkentDay(now),
          time: data.time,
          reason: data.reason,
          pickupBy: data.pickupBy,
          requestedAt: now,
        },
      });
      const name = studentName(student);
      await this.audit.write(
        actor,
        {
          module: 'ATTENDANCE',
          action: 'earlyExit.create',
          summary: `${name} — ${data.time}`,
          entityId: request.id,
          params: { name, time: data.time },
        },
        tx,
      );
      return request;
    });
    // Ota-ona nomidan xodim yaratdi — sinf rahbariga push (o'zi yaratgan bo'lsa — yo'q).
    await this.pushes.requested(request, actor.staffId);
    return toEarlyExitView(request);
  }

  /**
   * Tasdiqlash: bugungi yozuv "erta ketdi" bo'ladi; qaror ota-onaga yuboriladi (rad etish sababi bilan). Ilovada qaror
   * PIN / biometrikadan keyingi qayta tasdiq imzosi bilan (`@StepUp()`, kontrollerda — TZ U32, U62) va rad etish — tayyor
   * sabab bilan. `confirm` maydoni eski ilovalar uchun qabul qilinadi, tasdiq — imzoning o'zi.
   */
  async decide(actor: SchoolActor, id: string, input: unknown) {
    assertCan(actor, 'attendance.earlyExit');
    const { approve, rejectReason: reason } = parseOrThrow(decisionSchema, input);
    if (actor.channel === 'MOBILE' && !approve && !reason) throw invalid('rejectReason: errors.form.required');
    const rejectReason = approve ? null : (reason ?? null);
    const now = this.clock.now();
    const today = tashkentDay(now);
    const status: EarlyExitStatus = approve ? 'APPROVED' : 'REJECTED';
    const request = await this.prisma.$transaction(async (tx) => {
      const found = await tx.schoolEarlyExit.findFirst({ where: { id, schoolId: actor.schoolId } });
      if (!found) throw notFound(id);
      assertClassInScope(actor, 'attendance.earlyExit', found.classId);
      // Telefon ro'yxati faqat bugungini ko'rsatadi — eski so'rov faqat panelda hal qilinadi.
      if (actor.channel === 'MOBILE' && found.date !== today) throw forbidden('MOBILE_DATE_LIMIT');
      if (found.status !== 'PENDING') throw conflict(found.status);
      // Parallel qarorda faqat bittasi o'tadi (holat sharti bilan yangilash).
      const { count } = await tx.schoolEarlyExit.updateMany({
        where: { id, status: 'PENDING' },
        data: { status, decidedByStaffId: actor.staffId, decidedAt: now, rejectReason },
      });
      if (count === 0) throw conflict('decided');
      const record = approve && found.date === today
        ? await tx.schoolAttendance.findUnique({ where: { studentId_date: { studentId: found.studentId, date: found.date } } })
        : null;
      if (record && record.status !== 'LEFT_EARLY') {
        await tx.schoolAttendanceCorrection.create({
          data: {
            attendanceId: record.id,
            at: now,
            byStaffId: actor.staffId,
            from: record.status,
            to: 'LEFT_EARLY',
            reason: `Erta ketish tasdiqlandi: ${found.reason}`,
          },
        });
        await tx.schoolAttendance.update({ where: { id: record.id }, data: { status: 'LEFT_EARLY', outAt: found.time } });
      }
      const student = await tx.schoolStudent.findUnique({ where: { id: found.studentId } });
      const name = student ? studentName(student) : found.studentId;
      await this.audit.write(
        actor,
        {
          module: 'ATTENDANCE',
          action: approve ? 'earlyExit.approve' : 'earlyExit.reject',
          summary: `${name} — ${found.time}`,
          entityId: found.id,
          params: { name, time: found.time },
        },
        tx,
      );
      return tx.schoolEarlyExit.findUniqueOrThrow({ where: { id } });
    });
    await this.notify.notifyDecision({
      schoolId: actor.schoolId,
      studentId: request.studentId,
      date: request.date,
      requestId: request.id,
      approved: approve,
      rejectReason,
      time: request.time,
      logEarlyExit: approve && request.date === today,
    });
    await this.pushes.decided(request);
    // Tasdiqlangan erta ketish chiqish vaqtini yozadi — School Mode shu vaqtdan keyin to'xtaydi.
    if (approve && request.date === today) await this.schoolMode.refreshStudent(request.studentId);
    return toEarlyExitView(request);
  }
}
