// O'qituvchi ilovasidagi uy ishi (TZ U20–U21, P20a): berishdan oldingi tekshiruvlar (fan — dars yuklamasidan, 1–4-sinflar
// ilovadan faqat maktab yoqqanda), standart muddat (shu fanning keyingi darsi), «Mening topshiriqlarim» (sahifalangan,
// ishlar soni bilan) va faqat o'z topshirig'ini tahrirlash.

import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma, SchoolSubjectKey } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { addDays, tashkentDay } from '../../common/time/tashkent';
import { AttendanceClock } from '../attendance/attendance-time';
import { activeTeachingWhere } from '../auth/staff-scope';
import { isSchoolWide, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { forbidden, invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { compareClasses } from '../common/list-query';
import { defaultDueDate } from './assignment-due';
import { canManageAssignment } from './assignment-access';
import { LIVE_ASSIGNMENT } from './assignment-visibility';
import { assignmentPatchSchema, myAssignmentsQuerySchema, WRITTEN_KIND } from './school-learning.schemas';

/** «Mening topshiriqlarim» sahifasi hajmi. */
export const MY_ASSIGNMENTS_PAGE_SIZE = 20;
/** Boshlang'ich sinflar (TZ U20): yozma uy ishi maktab yoqmaguncha ilovadan berilmaydi. */
const PRIMARY_MAX_GRADE = 4;
const HOLIDAY_LOOKAHEAD_DAYS = 21;
/** Sonlar tekshirish ekrani bilan bir xil bo'lsin: arxivlangan o'quvchining ishi sanalmaydi. */
const ACTIVE_STUDENT = { archived: false } as const;

type ClassRow = { id: string; grade: number; shift: { weekdays: number[] } };

@Injectable()
export class TeacherAssignmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
  ) {}

  /**
   * Topshiriq berishdan oldin: fan — xodimning shu sinflardagi faol dars yuklamasidan (rahbar o'z sinfida va maktab
   * miqyosidagi xodim — istalgan fan); ilovadan yozma uy ishi 1–4-sinflarga faqat maktab yoqqanda; muddat berilmasa —
   * standart. Natija — saqlanadigan muddat.
   */
  async prepare(actor: SchoolActor, input: { classIds: string[]; subjectKey?: SchoolSubjectKey; dueDate?: string; written: boolean }): Promise<string> {
    const today = tashkentDay(this.clock.now());
    const classes = await this.prisma.schoolClass.findMany({
      where: { schoolId: actor.schoolId, id: { in: input.classIds } },
      select: { id: true, grade: true, shift: { select: { weekdays: true } } },
    });
    // Telefondan fan majburiy (dars yuklamasidan tanlanadi) — fan tekshiruvi chetlab o'tilmasin; panelda ixtiyoriy.
    if (actor.channel === 'MOBILE' && !input.subjectKey) throw invalid('subjectKey: errors.form.required');
    if (input.subjectKey) await this.assertSubject(actor, input.classIds, input.subjectKey, today);
    if (input.written && actor.channel === 'MOBILE' && classes.some((c) => c.grade <= PRIMARY_MAX_GRADE)) {
      const school = await this.prisma.school.findUniqueOrThrow({ where: { id: actor.schoolId }, select: { primaryHomework: true } });
      if (!school.primaryHomework) {
        throw new ForbiddenException({ code: 'PRIMARY_HOMEWORK_OFF', message: 'Homework for grades 1–4 is off in this school' });
      }
    }
    const due = input.dueDate ?? (await this.defaultDue(actor.schoolId, classes, input.subjectKey ?? null, today));
    if (due < today) throw invalid('dueDate: errors.form.invalidDate');
    return due;
  }

  private async assertSubject(actor: SchoolActor, classIds: string[], subject: SchoolSubjectKey, today: string): Promise<void> {
    if (isSchoolWide(actor)) return;
    const rows = await this.prisma.schoolTeachingAssignment.findMany({
      where: { schoolId: actor.schoolId, staffId: actor.staffId, classId: { in: classIds }, ...activeTeachingWhere(today) },
      select: { classId: true, subject: true },
    });
    const ok = classIds.every(
      // Fani belgilanmagan yoki boshlang'ich (PRIMARY) yuklama — sinfdagi istalgan fan (P16 qoidasi bilan bir xil).
      (classId) =>
        actor.homeroomClassIds.includes(classId) ||
        rows.some((r) => r.classId === classId && (r.subject === subject || r.subject === null || r.subject === SchoolSubjectKey.PRIMARY)),
    );
    if (!ok) throw invalid('subjectKey: errors.form.required');
  }

  /** Har sinf uchun shu fanning keyingi darsi; bir nechta sinfda — eng kechi (hammasida dars bo'lib o'tsin). */
  private async defaultDue(schoolId: string, classes: readonly ClassRow[], subject: SchoolSubjectKey | null, today: string): Promise<string> {
    const [lessons, holidays] = await Promise.all([
      this.prisma.schoolTimetableLesson.findMany({ where: { schoolId, classId: { in: classes.map((c) => c.id) } }, select: { classId: true, weekday: true, subject: true } }),
      this.prisma.schoolHoliday.findMany({ where: { schoolId, date: { gt: today, lte: addDays(today, HOLIDAY_LOOKAHEAD_DAYS) } }, select: { date: true } }),
    ]);
    const dates = classes.map((c) => defaultDueDate({ today, shift: c.shift, holidays, lessons: lessons.filter((l) => l.classId === c.id), subject }));
    return dates.sort().at(-1) ?? addDays(today, 1);
  }

  /** «Mening topshiriqlarim» (TZ U21): faqat o'zimniki, eng yangisi birinchi, bazada sahifalangan. */
  async mine(actor: SchoolActor, query: unknown) {
    const { page, pendingReview } = parseOrThrow(myAssignmentsQuerySchema, query ?? {});
    const where: Prisma.SchoolLearningAssignmentWhereInput = {
      ...LIVE_ASSIGNMENT,
      schoolId: actor.schoolId,
      byStaffId: actor.staffId,
      ...(pendingReview && { materialKind: WRITTEN_KIND, submissions: { some: { status: 'SUBMITTED' as const, student: ACTIVE_STUDENT } } }),
    };
    const [total, rows] = await Promise.all([
      this.prisma.schoolLearningAssignment.count({ where }),
      this.prisma.schoolLearningAssignment.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * MY_ASSIGNMENTS_PAGE_SIZE,
        take: MY_ASSIGNMENTS_PAGE_SIZE,
      }),
    ]);
    const ids = rows.map((r) => r.id);
    const [counts, classes] = await Promise.all([
      this.prisma.schoolHomeworkSubmission.groupBy({ by: ['assignmentId', 'status'], where: { assignmentId: { in: ids }, student: ACTIVE_STUDENT }, _count: { _all: true } }),
      this.prisma.schoolClass.findMany({ where: { schoolId: actor.schoolId, id: { in: [...new Set(rows.flatMap((r) => r.classIds))] } }, select: { id: true, name: true, grade: true, letter: true } }),
    ]);
    const classById = new Map(classes.map((c) => [c.id, c]));
    const countOf = (id: string, status: string) => counts.find((c) => c.assignmentId === id && c.status === status)?._count._all ?? 0;
    return {
      page,
      pageSize: MY_ASSIGNMENTS_PAGE_SIZE,
      total,
      items: rows.map((a) => ({
        id: a.id,
        materialKind: a.materialKind,
        title: a.title,
        subjectKey: a.subjectKey,
        classIds: a.classIds,
        classNames: a.classIds.flatMap((id) => classById.get(id) ?? []).sort(compareClasses).map((c) => c.name),
        dueDate: a.dueDate,
        note: a.note,
        estimatedMinutes: a.estimatedMinutes,
        createdAt: a.createdAt.toISOString(),
        counts: { submitted: countOf(a.id, 'SUBMITTED'), accepted: countOf(a.id, 'ACCEPTED'), returned: countOf(a.id, 'RETURNED') },
      })),
    };
  }

  /** Faqat o'z topshirig'i (direktor / admin — har qanday, TZ P03); muddat o'tmishga qo'yilmaydi. Jurnalda. */
  async update(actor: SchoolActor, id: string, body: unknown) {
    const input = parseOrThrow(assignmentPatchSchema, body ?? {});
    if (Object.keys(input).length === 0) throw invalid('body: errors.form.required');
    const found = await this.prisma.schoolLearningAssignment.findFirst({ where: { ...LIVE_ASSIGNMENT, id, schoolId: actor.schoolId } });
    if (!found) throw notFound(id);
    if (!canManageAssignment(actor, found)) throw forbidden(id);
    const now = this.clock.now();
    // Faqat o'zgargan muddat tekshiriladi: muddati o'tgan topshiriqning izohini tahrirlash mumkin.
    if (input.dueDate !== undefined && input.dueDate !== found.dueDate && input.dueDate < tashkentDay(now)) throw invalid('dueDate: errors.form.invalidDate');
    if (input.title !== undefined && found.materialKind !== WRITTEN_KIND) throw invalid('title: errors.form.required');
    return this.prisma.$transaction(async (tx) => {
      // Shu orada o'chirilgan bo'lsa — tahrirlanmaydi (o'chirish bilan bir xil shartli yangilash).
      const res = await tx.schoolLearningAssignment.updateMany({ where: { ...LIVE_ASSIGNMENT, id: found.id }, data: { ...input, updatedAt: now } });
      if (res.count !== 1) throw notFound(id);
      const updated = await tx.schoolLearningAssignment.findUniqueOrThrow({ where: { id: found.id } });
      await this.audit.write(
        actor,
        {
          module: 'LEARNING',
          action: 'learning.update',
          summary: `"${updated.title ?? ''}" tahrirlandi`,
          entityId: found.id,
          before: { title: found.title, note: found.note, dueDate: found.dueDate, estimatedMinutes: found.estimatedMinutes },
          after: { title: updated.title, note: updated.note, dueDate: updated.dueDate, estimatedMinutes: updated.estimatedMinutes },
          params: { title: updated.title ?? '' },
        },
        tx,
      );
      return {
        id: updated.id,
        title: updated.title,
        subjectKey: updated.subjectKey,
        dueDate: updated.dueDate,
        note: updated.note,
        estimatedMinutes: updated.estimatedMinutes,
        updatedAt: now.toISOString(),
      };
    });
  }
}
