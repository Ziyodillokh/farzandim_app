// O'quvchilar (panel `studentsService`): filtr uchun sinflar, ro'yxat (doira,
// filtr, qidiruv, saralash) va karta tafsiloti. Yozish — `students-write`,
// 360° tarix va eslatmalar — `student-360`.

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import {
  actorCan,
  allowedClassIds,
  assertCan,
  assertCanAny,
  assertClassInScope,
  SchoolActor,
} from '../auth/school-actor';
import { toRecordView } from '../attendance/attendance-view';
import { deviceStateOf } from '../common/device-state';
import { runListQuery } from '../common/list-query';
import { notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import {
  redact,
  studentInclude,
  StudentRow,
  toExceptionView,
  toGuardianView,
  toStudentRow,
} from './student-view';
import { StudentFilter, studentFilterSchema } from './students.schemas';
import { toRecoveryView } from '../../modules/child-auth/child-recovery.service';

/**
 * To'liq ko'rinish (vasiylar, istisnolar, qurilma holati, tiklash so'rovlari) — faqat shu sinfda sinf rahbari vakolati
 * bo'lsa (`guardians.link` rahbarlikka bog'langan, TZ P14). Faqat dars beradigan sinfda, psixologda — minimal.
 */
function isMinimalFor(actor: SchoolActor, classId: string | null): boolean {
  if (!actorCan(actor, 'guardians.link')) return true;
  const full = allowedClassIds(actor, 'guardians.link');
  return full !== null && (!classId || !full.includes(classId));
}

@Injectable()
export class StudentsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Filtr va formalar uchun doiradagi sinflar, faqat id va nom: o'quvchilar sahifasi va to'lovlar filtri / eslatma oynasi (buxgalterda `students.view` yo'q). */
  async classOptions(actor: SchoolActor): Promise<Array<{ id: string; name: string }>> {
    assertCanAny(actor, ['students.view', 'payments.view']);
    const allowed = allowedClassIds(actor, actorCan(actor, 'students.view') ? 'students.view' : 'payments.view');
    return this.prisma.schoolClass.findMany({
      where: { schoolId: actor.schoolId, ...(allowed && { id: { in: allowed } }) },
      orderBy: [{ grade: 'asc' }, { letter: 'asc' }],
      select: { id: true, name: true },
    });
  }

  async list(actor: SchoolActor, query: unknown) {
    assertCan(actor, 'students.view');
    const filter = parseOrThrow(studentFilterSchema, query);
    if (filter.classId) assertClassInScope(actor, 'students.view', filter.classId);
    const rows = await this.rows(actor, filter);
    return runListQuery(rows, filter, {
      searchText: (r) => `${r.fullName} ${r.studentCode} ${r.className} ${r.guardianNames.join(' ')}`,
      sorters: {
        name: (r) => `${r.lastName} ${r.firstName}`,
        class: (r) => `${String(r.grade).padStart(2, '0')} ${r.className}`,
        birthDate: (r) => r.birthDate,
        link: (r) => r.linkStatus,
      },
      defaultSort: 'name',
    });
  }

  async get(actor: SchoolActor, id: string) {
    assertCan(actor, 'students.view');
    const student = await this.prisma.schoolStudent.findFirst({
      where: { id, schoolId: actor.schoolId },
      include: {
        ...studentInclude,
        class: { include: { shift: { select: { name: true } }, homeroom: { select: { fullName: true } } } },
      },
    });
    if (!student) throw notFound(id);
    assertClassInScope(actor, 'students.view', student.classId);
    const now = new Date();
    const today = await this.prisma.schoolAttendance.findUnique({
      where: { studentId_date: { studentId: id, date: tashkentDay(now) } },
      include: { corrections: { orderBy: { at: 'asc' } } },
    });
    const row = toStudentRow(student, today?.status ?? null, now);
    const extra = {
      homeroomName: student.class?.homeroom?.fullName ?? null,
      shiftName: student.class?.shift.name ?? '',
    };
    // Minimal ma'lumot (faqat ism va sinf): psixolog va shu sinfda faqat dars beradigan o'qituvchi (TZ P14).
    if (isMinimalFor(actor, student.classId)) {
      return { ...redact(row), ...extra, guardians: [], today: null, exceptions: [], deviceState: null, recoveryRequests: [] };
    }
    const [guardians, exceptions, recoveryRequests] = await Promise.all([
      this.prisma.schoolGuardian.findMany({
        where: { schoolId: actor.schoolId, students: { some: { studentId: id } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.schoolModeException.findMany({
        where: { schoolId: actor.schoolId, studentId: id },
        orderBy: { from: 'desc' },
      }),
      // Kirish (K1): maktab kanaliga tushgan ochiq tiklash so'rovlari — bola bog'langan bo'lsa va xodim ularga
      // javob bera olsa (`students.manage`; bildirishnoma ham faqat shularga boradi).
      student.childId && actorCan(actor, 'students.manage')
        ? this.prisma.childRecoveryRequest.findMany({
            where: { childId: student.childId, channel: 'SCHOOL', status: 'RECEIVED' },
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          })
        : [],
    ]);
    return {
      ...row,
      ...extra,
      guardians: guardians.map(toGuardianView),
      today: today ? toRecordView(today) : null,
      exceptions: exceptions.map(toExceptionView),
      deviceState: deviceStateOf(student, student.child, now),
      recoveryRequests: recoveryRequests.map(toRecoveryView),
    };
  }

  /** Doiradagi o'quvchilar qatorlari (ota-ona huquqi yo'q rol uchun — qisqartirilgan). */
  private async rows(actor: SchoolActor, filter: StudentFilter): Promise<StudentRow[]> {
    const allowed = allowedClassIds(actor, 'students.view');
    // Yashirin maydon bo'yicha filtr faqat hamma qatorni to'liq ko'radigan xodimga (qurilma ochilmasin).
    const minimal = !actorCan(actor, 'guardians.link') || allowedClassIds(actor, 'guardians.link') !== null;
    const where: Prisma.SchoolStudentWhereInput = {
      schoolId: actor.schoolId,
      ...(allowed && { classId: { in: allowed } }),
      ...(filter.classId && { classId: filter.classId }),
      ...(!filter.includeArchived && { archived: false }),
      // Qisqartirilgan rol uchun yashirin maydon bo'yicha filtr ham yo'q (qurilma ochilmasin).
      ...(filter.device && !minimal && { device: filter.device }),
    };
    const now = new Date();
    const [students, todays] = await Promise.all([
      this.prisma.schoolStudent.findMany({ where, include: studentInclude }),
      this.prisma.schoolAttendance.findMany({
        where: { schoolId: actor.schoolId, date: tashkentDay(now), student: where },
        select: { studentId: true, status: true },
      }),
    ]);
    const todayStatus = new Map(todays.map((r) => [r.studentId, r.status]));
    return students
      .map((s) => toStudentRow(s, todayStatus.get(s.id) ?? null, now))
      .map((r) => (isMinimalFor(actor, r.classId) ? redact(r) : r))
      .filter((r) => !filter.linkStatus || r.linkStatus === filter.linkStatus);
  }
}
