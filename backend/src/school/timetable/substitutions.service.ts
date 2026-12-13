// Dars o'rinbosarlari (TZ U37, P29c): sinfning ma'lum kundagi darsini boshqa xodim o'tadi — 1-dars yo'qlamasini ham u
// oladi (o'rinbosar → darsning o'qituvchisi → sinf rahbari, `attendance/roll-call.lessons.ts`). Panelda `timetable.manage`
// (sinf rahbari — faqat o'z sinfi). Bugundan `SUBSTITUTION_DAYS_AHEAD` kun oldinga, faqat o'quv kuni va jadvalda bor darsga;
// darsga bitta o'rinbosar. O'tgan kunniki o'chirilmaydi (tarix, yo'qlama kim olganini tushuntiradi). O'rinbosar — faol
// o'qituvchi, sinf rahbari, rahbariyat (direktor, admin, zavuch) yoki navbatchi (psixolog va buxgalter — yo'q). Jurnalda.

import { Injectable } from '@nestjs/common';
import { SchoolStaffRole, SchoolSubstitution } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { addDays, isoWeekday, tashkentDay } from '../../common/time/tashkent';
import { AttendanceClock } from '../attendance/attendance-time';
import { isUniqueViolation } from '../attendance/attendance-lookups';
import { assertCan, assertClassInScope, classScopeWhere, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { conflict, invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { dayOffOf } from './timetable-view';
import { substitutionInputSchema, substitutionQuerySchema } from './timetable.schemas';

const PERMISSION = 'timetable.manage';
/** O'rinbosarni shuncha kun oldinga tayinlash mumkin. */
export const SUBSTITUTION_DAYS_AHEAD = 60;
const LIST_LIMIT = 300;
export const SUBSTITUTE_ROLES: readonly SchoolStaffRole[] = ['TEACHER', 'HOMEROOM', 'ADMIN', 'DIRECTOR', 'ACADEMIC_DEPUTY', 'DUTY'];

type Row = SchoolSubstitution & { class: { name: string }; staff: { fullName: string } };

const include = { class: { select: { name: true } }, staff: { select: { fullName: true } } } as const;

const toView = (row: Row, subject: string | null) => ({
  id: row.id,
  classId: row.classId,
  className: row.class.name,
  date: row.date,
  periodNo: row.periodNo,
  subject,
  staffId: row.staffId,
  staffName: row.staff.fullName,
});

const slotKey = (classId: string, weekday: number, periodNo: number) => `${classId}:${weekday}:${periodNo}`;

@Injectable()
export class SubstitutionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
  ) {}

  /** Bugundan boshlab tayinlanganlar (doiradagi sinflar) va o'rinbosar tanlovi uchun xodimlar. */
  async list(actor: SchoolActor, query: unknown) {
    assertCan(actor, PERMISSION);
    const { classId } = parseOrThrow(substitutionQuerySchema, query ?? {});
    if (classId) assertClassInScope(actor, PERMISSION, classId);
    const today = tashkentDay(this.clock.now());
    const [rows, staff] = await Promise.all([
      this.prisma.schoolSubstitution.findMany({
        where: { schoolId: actor.schoolId, date: { gte: today }, ...classScopeWhere(actor, PERMISSION), ...(classId && { classId }) },
        orderBy: [{ date: 'asc' }, { periodNo: 'asc' }, { classId: 'asc' }],
        take: LIST_LIMIT,
        include,
      }),
      this.prisma.schoolStaff.findMany({
        where: { schoolId: actor.schoolId, active: true, anonymizedAt: null, role: { in: [...SUBSTITUTE_ROLES] } },
        select: { id: true, fullName: true },
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      }),
    ]);
    const subjects = await this.subjectsOf(rows);
    return {
      items: rows.map((r) => toView(r, subjects.get(slotKey(r.classId, isoWeekday(r.date), r.periodNo)) ?? null)),
      staff: staff.map((s) => ({ staffId: s.id, fullName: s.fullName })),
    };
  }

  async create(actor: SchoolActor, body: unknown) {
    assertCan(actor, PERMISSION);
    const input = parseOrThrow(substitutionInputSchema, body ?? {});
    const cls = await this.prisma.schoolClass.findFirst({ where: { id: input.classId, schoolId: actor.schoolId }, include: { shift: true } });
    if (!cls) throw notFound(input.classId);
    assertClassInScope(actor, PERMISSION, cls.id);
    const today = tashkentDay(this.clock.now());
    if (input.date < today || input.date > addDays(today, SUBSTITUTION_DAYS_AHEAD)) throw invalid('date: errors.substitution.outOfRange');
    const holidays = await this.prisma.schoolHoliday.findMany({ where: { schoolId: actor.schoolId, date: input.date }, select: { date: true, name: true } });
    if (dayOffOf(input.date, cls.shift, new Map(holidays.map((h) => [h.date, h.name])))) throw invalid('date: errors.substitution.notSchoolDay');
    const lesson = await this.prisma.schoolTimetableLesson.findFirst({
      where: { classId: cls.id, weekday: isoWeekday(input.date), periodNo: input.periodNo },
      select: { subject: true },
    });
    if (!lesson) throw invalid('periodNo: errors.substitution.noLesson');
    const staff = await this.prisma.schoolStaff.findFirst({
      where: { id: input.staffId, schoolId: actor.schoolId, active: true, anonymizedAt: null, role: { in: [...SUBSTITUTE_ROLES] } },
      select: { id: true, fullName: true },
    });
    if (!staff) throw invalid('staffId: errors.substitution.staff');
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.schoolSubstitution.create({
          data: { schoolId: actor.schoolId, classId: cls.id, date: input.date, periodNo: input.periodNo, staffId: staff.id },
          include,
        });
        await this.audit.write(
          actor,
          {
            module: 'CLASSES',
            action: 'timetable.substitute',
            summary: `${cls.name}: ${input.date}, ${input.periodNo}-dars — o'rinbosar ${staff.fullName}`,
            entityId: created.id,
            after: toView(created, lesson.subject),
            params: { name: cls.name, date: input.date, periodNo: input.periodNo, staffName: staff.fullName },
          },
          tx,
        );
        return created;
      });
      return toView(row, lesson.subject);
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('timetable.substitution: this lesson already has a substitute');
      throw error;
    }
  }

  async remove(actor: SchoolActor, id: string) {
    assertCan(actor, PERMISSION);
    const found = await this.prisma.schoolSubstitution.findFirst({ where: { id, schoolId: actor.schoolId }, include });
    if (!found) throw notFound(id);
    assertClassInScope(actor, PERMISSION, found.classId);
    if (found.date < tashkentDay(this.clock.now())) throw conflict('timetable.substitution: past substitutions are kept');
    await this.prisma.$transaction(async (tx) => {
      await tx.schoolSubstitution.delete({ where: { id: found.id } });
      await this.audit.write(
        actor,
        {
          module: 'CLASSES',
          action: 'timetable.substituteRemove',
          summary: `${found.class.name}: ${found.date}, ${found.periodNo}-dars — o'rinbosar olib tashlandi (${found.staff.fullName})`,
          entityId: found.id,
          before: toView(found, null),
          params: { name: found.class.name, date: found.date, periodNo: found.periodNo, staffName: found.staff.fullName },
        },
        tx,
      );
    });
    return { id: found.id };
  }

  /** Jadvaldagi fan (sinf + hafta kuni + dars raqami). */
  private async subjectsOf(rows: readonly Row[]): Promise<Map<string, string>> {
    if (rows.length === 0) return new Map();
    const lessons = await this.prisma.schoolTimetableLesson.findMany({
      where: { classId: { in: [...new Set(rows.map((r) => r.classId))] } },
      select: { classId: true, weekday: true, periodNo: true, subject: true },
    });
    return new Map(lessons.map((l) => [slotKey(l.classId, l.weekday, l.periodNo), l.subject]));
  }
}
