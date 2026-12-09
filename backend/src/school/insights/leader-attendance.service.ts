// «Rahbar» telefonidagi davomat (TZ U54): bugungi sinflar — eng muammolisi tepada (kechikkan yo'qlama, keyin eng past foiz)
// va sinf ichida kim yo'q, nima uchun va vasiy telefoni (bir bosishda qo'ng'iroq; panelda o'quvchi kartasida ham shu
// telefonlar ko'rinadi). Hisob davomat taxtasidan (`AttendanceBoardService`) — panel bilan bir xil raqamlar. Belgilash —
// mavjud `POST /attendance/mark` (admin; direktor rolida yo'q).

import { Injectable } from '@nestjs/common';
import { AttendanceStatus } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { AttendanceBoardService } from '../attendance/attendance-board.service';
import { AttendanceClock, hhmmToMinutes, isSchoolDay, tashkentMinute } from '../attendance/attendance-time';
import { addCount, DayCounts, EMPTY_COUNTS, recordInclude, studentName } from '../attendance/attendance-view';
import { assertCan, assertClassInScope, SchoolActor } from '../auth/school-actor';
import { compareUz } from '../common/list-query';
import { notFound } from '../common/school-errors';
import { compareLeaderClasses, firstLessonEndMinute, isRollcallLate } from './leader-rules';

/** «Kim yo'q»: kelmagan, sababli, erta ketgan va hali belgilanmagan (`null`). */
const MISSING: ReadonlySet<AttendanceStatus | null> = new Set<AttendanceStatus | null>(['ABSENT', 'EXCUSED', 'LEFT_EARLY', null]);

/** Sinf qatori — sinf rahbarining ismisiz: kechikkan yo'qlama sinf darajasida («Ustoz kafolati»). */
export interface LeaderClassRow {
  classId: string;
  className: string;
  grade: number;
  letter: string;
  shiftName: string;
  counts: DayCounts;
  /** Hech kim belgilanmagan bo'lsa — `null` (0% emas). */
  rate: number | null;
  rollcallLate: boolean;
}

@Injectable()
export class LeaderAttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly board: AttendanceBoardService,
    private readonly clock: AttendanceClock,
  ) {}

  /** Bugungi o'quv kunidagi sinflar (tartiblanmagan) va maktab yig'masi — bosh sahifa ham shundan foydalanadi. */
  async today(actor: SchoolActor): Promise<{ date: string; totals: DayCounts; rows: LeaderClassRow[] }> {
    const minute = tashkentMinute(this.clock.now());
    const board = await this.board.board(actor, {});
    const dayRows = board.rows.filter((r) => r.schoolDay);
    const classes = await this.prisma.schoolClass.findMany({
      where: { schoolId: actor.schoolId, id: { in: dayRows.map((r) => r.classId) } },
      select: { id: true, letter: true, shift: { select: { start: true, end: true, periods: true } } },
    });
    const classOf = new Map(classes.map((c) => [c.id, c]));
    const rows = dayRows.flatMap((r): LeaderClassRow[] => {
      const cls = classOf.get(r.classId);
      if (!cls) return [];
      const decided = r.counts.total - r.counts.pending;
      return [
        {
          classId: r.classId,
          className: r.className,
          grade: r.grade,
          letter: cls.letter,
          shiftName: r.shiftName,
          counts: r.counts,
          rate: decided > 0 ? r.rate : null,
          rollcallLate: isRollcallLate(r.counts, minute, firstLessonEndMinute(cls.shift), hhmmToMinutes(cls.shift.end)),
        },
      ];
    });
    return { date: board.date, totals: board.totals, rows };
  }

  async classes(actor: SchoolActor) {
    assertCan(actor, 'attendance.view');
    const { date, totals, rows } = await this.today(actor);
    return { generatedAt: this.clock.now().toISOString(), date, totals, classes: [...rows].sort(compareLeaderClasses) };
  }

  /** Sinf ichida kim yo'q va nima uchun (oxirgi tuzatish sababi), vasiylar telefoni bilan. */
  async classDetail(actor: SchoolActor, classId: string) {
    assertCan(actor, 'attendance.view');
    assertCan(actor, 'students.view');
    const cls = await this.prisma.schoolClass.findFirst({
      where: { id: classId, schoolId: actor.schoolId },
      select: { id: true, name: true, shift: { select: { weekdays: true } } },
    });
    if (!cls) throw notFound(classId);
    assertClassInScope(actor, 'attendance.view', classId);
    const now = this.clock.now();
    const date = tashkentDay(now);
    const header = { generatedAt: now.toISOString(), classId: cls.id, className: cls.name, date };
    // Dam olish / bayram / smena ishlamaydigan kun — ro'yxatdagidek hech kim «yo'q» emas (taxta bilan bir xil).
    const holiday = await this.prisma.schoolHoliday.findUnique({ where: { schoolId_date: { schoolId: actor.schoolId, date } } });
    if (!isSchoolDay(date, cls.shift, new Set(holiday ? [date] : []))) return { ...header, schoolDay: false, counts: EMPTY_COUNTS, missing: [] };
    const students = await this.prisma.schoolStudent.findMany({
      where: { schoolId: actor.schoolId, classId, archived: false },
      select: { id: true, firstName: true, lastName: true },
    });
    const ids = students.map((s) => s.id);
    const [records, links] = await Promise.all([
      this.prisma.schoolAttendance.findMany({ where: { schoolId: actor.schoolId, date, studentId: { in: ids } }, include: recordInclude }),
      this.prisma.schoolStudentGuardian.findMany({
        where: { studentId: { in: ids } },
        select: { studentId: true, guardian: { select: { fullName: true, relation: true, phone: true, createdAt: true } } },
      }),
    ]);
    const recordOf = new Map(records.map((r) => [r.studentId, r]));
    const guardiansOf = new Map<string, Array<{ name: string; relation: string; phone: string; createdAt: Date }>>();
    for (const { studentId, guardian } of links) {
      const list = guardiansOf.get(studentId) ?? [];
      list.push({ name: guardian.fullName, relation: guardian.relation, phone: guardian.phone, createdAt: guardian.createdAt });
      guardiansOf.set(studentId, list);
    }
    const counts = students.reduce((acc, s) => addCount(acc, recordOf.get(s.id)?.status ?? null), EMPTY_COUNTS);
    const missing = students
      .map((s) => ({ s, name: studentName(s), record: recordOf.get(s.id) ?? null }))
      .filter(({ record }) => MISSING.has(record?.status ?? null))
      .sort((a, b) => compareUz(a.name, b.name))
      .map(({ s, name, record }) => ({
        studentId: s.id,
        name,
        status: record?.status ?? null,
        inAt: record?.inAt ?? null,
        outAt: record?.outAt ?? null,
        reason: record?.corrections.at(-1)?.reason ?? null,
        guardians: (guardiansOf.get(s.id) ?? [])
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map(({ name: guardianName, relation, phone }) => ({ name: guardianName, relation, phone })),
      }));
    return { ...header, schoolDay: true, counts, missing };
  }
}
