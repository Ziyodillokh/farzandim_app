// O'qituvchining «Bugun» ekrani (TZ U10) va «Administratsiyaga xabar» (U11). Faqat o'zi haqida: o'z darslari (dars
// jadvalida unga tushgan — `lesson-teacher.ts`), qo'ng'iroq bo'yicha hozirgi bosqich, bitta navbat (o'qilmagan ota-ona
// suhbatlari, tekshiriladigan ishlar, sinf rahbari qarorlari — har biri tegishli ruxsat bo'lsagina) va ma'lumot xatolari.

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/database/prisma.service';
import { isoWeekday, tashkentDay } from '../../common/time/tashkent';
import { AttendanceClock } from '../attendance/attendance-time';
import { actorCan, classScopeWhere, SchoolActor } from '../auth/school-actor';
import { activeTeachingWhere } from '../auth/staff-scope';
import { forbidden, notFound } from '../common/school-errors';
import { rolesWith } from '../common/staff-recipients';
import { parseOrThrow } from '../common/school-zod';
import { WRITTEN_KIND } from '../learning/school-learning.schemas';
import { bellPhase, tashkentMinute } from '../school-mode/school-mode-time';
import { toShiftLike } from '../school-mode/school-mode-store';
import { daySubstitutions, substituteMap, substitutionKey } from '../timetable/day-substitutions';
import { resolveLessonTeacher } from '../timetable/lesson-teacher';
import { teachingCandidatesOf } from '../timetable/teaching-candidates';
import { lessonPeriods, parsePeriods } from '../timetable/timetable-rules';
import { dayOffOf } from '../timetable/timetable-view';
import { assignmentIssues, bellLesson, lessonStates, TodayLesson } from './me-today.rules';
import { dataIssueInputSchema, TEACHER_DATA_ISSUE_KIND } from './me.schemas';

const TIMETABLE_HREF = '/timetable';

@Injectable()
export class MeTodayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: AttendanceClock,
  ) {}

  async today(actor: SchoolActor) {
    const now = this.clock.now();
    const day = tashkentDay(now);
    const weekday = isoWeekday(day);
    const minute = tashkentMinute(now);
    const teaching = actor.teachingClassIds;
    // Bugungi o'rinbosarlar: o'z sinflarimdagi (darsimni boshqa xodim o'tadi) va menga tayinlanganlari (boshqa sinf ham).
    const substitutions = await daySubstitutions(this.prisma, actor.schoolId, day, { classIds: teaching, staffIds: [actor.staffId] });
    const substitute = substituteMap(substitutions);
    const lessonClassIds = [...new Set([...teaching, ...substitutions.filter((s) => s.staffId === actor.staffId).map((s) => s.classId)])];
    // Sinf rahbari sinfi birinchi — qo'ng'iroq jadvali uchun asosiy smena.
    const classIds = [...new Set([...actor.homeroomClassIds, ...lessonClassIds])];
    const [classes, holiday, lessons, candidates, assignments, queue] = await Promise.all([
      this.prisma.schoolClass.findMany({
        where: { schoolId: actor.schoolId, id: { in: classIds } },
        select: { id: true, name: true, shift: true },
      }),
      this.prisma.schoolHoliday.findFirst({ where: { schoolId: actor.schoolId, date: day } }),
      this.prisma.schoolTimetableLesson.findMany({ where: { schoolId: actor.schoolId, classId: { in: lessonClassIds } } }),
      teachingCandidatesOf(this.prisma, actor.schoolId, lessonClassIds, day),
      this.prisma.schoolTeachingAssignment.findMany({
        where: { schoolId: actor.schoolId, staffId: actor.staffId, classId: { in: teaching }, ...activeTeachingWhere(day) },
        select: { classId: true, subject: true },
      }),
      this.queue(actor),
    ]);
    const classById = new Map(classes.map((c) => [c.id, c]));
    const teacherOf = (l: (typeof lessons)[number]) => resolveLessonTeacher(l, candidates.get(l.classId) ?? [])?.staffId ?? null;
    // Jadval bo'yicha meniki (hafta bo'yi) — ma'lumot xatolari shundan; o'rinbosarlik faqat bugungi darslarga ta'sir qiladi.
    const mine = lessons.filter((l) => teaching.includes(l.classId) && teacherOf(l) === actor.staffId);
    const holidays = new Map(holiday ? [[holiday.date, holiday.name]] : []);

    const todays = lessons
      .filter((l) => l.weekday === weekday)
      .flatMap((l): TodayLesson[] => {
        const covering = substitute.get(substitutionKey(l.classId, l.periodNo));
        const scheduled = teacherOf(l);
        // Bugun o'rinbosar bo'lsa — darsni u o'tadi (men emas yoki men — boshqaning o'rniga).
        if ((covering ?? scheduled) !== actor.staffId) return [];
        const cls = classById.get(l.classId);
        if (!cls || dayOffOf(day, cls.shift, holidays)) return [];
        // Qo'ng'iroq jadvalida endi yo'q davr — vaqtini bilib bo'lmaydi, ko'rsatilmaydi.
        const period = lessonPeriods(parsePeriods(cls.shift.periods)).find((p) => p.no === l.periodNo);
        if (!period) return [];
        return [
          {
            lessonId: l.id,
            classId: l.classId,
            className: cls.name,
            subject: l.subject,
            room: l.room,
            periodNo: l.periodNo,
            start: period.start,
            end: period.end,
            ...(covering === actor.staffId && scheduled !== actor.staffId && { substitute: true as const }),
          },
        ];
      });
    const withStates = lessonStates(todays, minute);

    const orderedClasses = classIds.flatMap((id) => classById.get(id) ?? []);
    // Smena: hozirgi / keyingi / oxirgi darsniki; darssiz kunda — bugun ishlaydigan birinchi sinfniki (rahbarlik sinfi oldin).
    const workingClass = orderedClasses.find((c) => c.shift.weekdays.includes(weekday)) ?? orderedClasses[0];
    const primary = classById.get(bellLesson(withStates)?.classId ?? '')?.shift ?? workingClass?.shift ?? null;
    const dayOff = holiday
      ? { reason: 'HOLIDAY' as const, name: holiday.name }
      : orderedClasses.length > 0 && orderedClasses.every((c) => !c.shift.weekdays.includes(weekday))
        ? { reason: 'WEEKEND' as const }
        : null;

    return {
      date: day,
      weekday,
      dayOff,
      bell: primary ? bellPhase(toShiftLike(primary), day, minute, holiday ? [holiday] : []) : null,
      lessons: withStates,
      queue,
      dataIssues: assignmentIssues(
        assignments.map((a) => ({ classId: a.classId, className: classById.get(a.classId)?.name ?? '', subject: a.subject })),
        mine,
      ),
    };
  }

  /** Bitta navbat: har son faqat tegishli ruxsat bo'lsa (yo'q bo'lsa — `null`, ilova bo'limni ko'rsatmaydi). */
  private async queue(actor: SchoolActor) {
    const when = (allowed: boolean, count: () => Promise<number>) => (allowed ? count() : Promise.resolve(null));
    const [unreadThreads, toReview, earlyExitsToDecide] = await Promise.all([
      when(actorCan(actor, 'inbox.parents'), () =>
        this.prisma.schoolParentThread.count({ where: { schoolId: actor.schoolId, staffId: actor.staffId, staffUnread: { gt: 0 } } }),
      ),
      when(actorCan(actor, 'learning.assign'), () =>
        this.prisma.schoolHomeworkSubmission.count({
          where: {
            status: 'SUBMITTED',
            assignment: { schoolId: actor.schoolId, byStaffId: actor.staffId, deletedAt: null, materialKind: WRITTEN_KIND },
          },
        }),
      ),
      when(actorCan(actor, 'attendance.earlyExit'), () =>
        this.prisma.schoolEarlyExit.count({
          where: { schoolId: actor.schoolId, status: 'PENDING', ...classScopeWhere(actor, 'attendance.earlyExit') },
        }),
      ),
    ]);
    return { unreadThreads, toReview, earlyExitsToDecide };
  }

  /**
   * «Administratsiyaga xabar» (TZ U11): `teaching.manage` egalari (direktor, admin) lentasiga. Bitta xodim — bitta tur,
   * sinf va kun uchun bitta yozuv (qayta yuborish yangisini qo'shmaydi, izoh va vaqtni yangilaydi).
   */
  async reportIssue(actor: SchoolActor, body: unknown) {
    const input = parseOrThrow(dataIssueInputSchema, body ?? {});
    let className = '';
    if (input.classId !== undefined) {
      const scope = new Set([...actor.teachingClassIds, ...actor.homeroomClassIds]);
      if (!scope.has(input.classId)) throw forbidden('me.dataIssue: class out of scope');
      const cls = await this.prisma.schoolClass.findFirst({ where: { id: input.classId, schoolId: actor.schoolId }, select: { name: true } });
      if (!cls) throw notFound(input.classId);
      className = cls.name;
    }
    const now = this.clock.now();
    const id = `data-issue:${actor.staffId}:${input.kind}:${input.classId ?? 'school'}:${tashkentDay(now)}`;
    // Izohsiz qayta yuborish oldingi izohni o'chirmaydi.
    const previous = input.note === undefined ? await this.prisma.schoolStaffNotification.findUnique({ where: { id }, select: { params: true } }) : null;
    const previousNote = (previous?.params as Record<string, unknown> | null | undefined)?.note;
    const note = input.note ?? (typeof previousNote === 'string' ? previousNote : '');
    const params = { name: actor.name, className, issue: input.kind, note };
    await this.prisma.schoolStaffNotification.upsert({
      where: { id },
      create: {
        id,
        schoolId: actor.schoolId,
        kind: TEACHER_DATA_ISSUE_KIND,
        at: now,
        roles: rolesWith('teaching.manage'),
        classIds: [],
        staffIds: [],
        params,
        href: TIMETABLE_HREF,
      },
      update: { at: now, params },
    });
    return { sent: true };
  }
}
