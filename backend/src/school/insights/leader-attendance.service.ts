// «Rahbar» telefonidagi davomat (TZ U54): bugungi sinflar — eng muammolisi tepada (kechikkan yo'qlama, keyin eng past foiz)
// va sinf ichida kim yo'q, nima uchun va vasiy telefoni (bir bosishda qo'ng'iroq; panelda o'quvchi kartasida ham shu
// telefonlar ko'rinadi). Hisob davomat taxtasidan (`AttendanceBoardService`) — panel bilan bir xil raqamlar. Belgilash —
// mavjud `POST /attendance/mark` (admin; direktor rolida yo'q).
//
// Shuningdek (dizayn D03–D05): butun maktab bo'yicha bugun kechikkan / kelmagan o'quvchilar (sinf doirasida, sahifalab),
// sinf ichida kechikkanlar va kelmaganlar oilasiga xabar ketgan payt, oldingi o'quv kunining shu soatdagi hisoblagichlari
// (trend). Hech qayerda sinf rahbari ismi va yo'qlama vaqti yo'q («Ustoz kafolati», xavfsizlik auditi H4).

import { Injectable } from '@nestjs/common';
import { AttendanceStatus } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { AttendanceBoardService } from '../attendance/attendance-board.service';
import { loadHolidays } from '../attendance/attendance-lookups';
import { AttendanceClock, hhmmToMinutes, isSchoolDay, tashkentMinute } from '../attendance/attendance-time';
import { addCount, DayCounts, EMPTY_COUNTS, recordInclude, studentName } from '../attendance/attendance-view';
import { allowedClassIds, assertCan, assertClassInScope, SchoolActor } from '../auth/school-actor';
import { pageOf } from '../comms/comms-paging';
import { compareClasses, compareUz } from '../common/list-query';
import { notFound } from '../common/school-errors';
import { msg, parseOrThrow } from '../common/school-zod';
import { loadParentReach } from './leader-parent-reach';
import { compareLeaderClasses, firstLessonEndMinute, isRollcallLate } from './leader-rules';
import { countsAt, previousSchoolDay, sameClockOn, StatusHistory } from './leader-trend';

/** «Kim yo'q»: kelmagan, sababli, erta ketgan va hali belgilanmagan (`null`). */
const MISSING: ReadonlySet<AttendanceStatus | null> = new Set<AttendanceStatus | null>(['ABSENT', 'EXCUSED', 'LEFT_EARLY', null]);

/** Butun maktab ro'yxati (D04): bitta sahifada ko'pi bilan. */
const MAX_LIST_PAGE = 50;

const studentListSchema = z
  .object({
    status: z.enum(['LATE', 'ABSENT'], { error: msg.required }),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_LIST_PAGE).default(30),
  })
  .strict();

/** Oldingi o'quv kuni shu soatdagi hisoblagichlar (trend uchun). */
export interface PreviousDayCounts {
  date: string;
  counts: DayCounts;
}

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
    if (!isSchoolDay(date, cls.shift, new Set(holiday ? [date] : []))) {
      return { ...header, schoolDay: false, counts: EMPTY_COUNTS, missing: [], late: [] };
    }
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
    const named = students
      .map((s) => ({ s, name: studentName(s), record: recordOf.get(s.id) ?? null }))
      .sort((a, b) => compareUz(a.name, b.name));
    const absentees = named.filter(({ record }) => MISSING.has(record?.status ?? null));
    const reach = await loadParentReach(this.prisma, absentees.map(({ s }) => s.id), date);
    const missing = absentees.map(({ s, name, record }) => ({
      studentId: s.id,
      name,
      status: record?.status ?? null,
      inAt: record?.inAt ?? null,
      outAt: record?.outAt ?? null,
      reason: record?.corrections.at(-1)?.reason ?? null,
      guardians: (guardiansOf.get(s.id) ?? [])
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map(({ name: guardianName, relation, phone }) => ({ name: guardianName, relation, phone })),
      ...reach(s.id),
    }));
    // Kechikkanlar (D05 «Kechikdi») — kelgan vaqti bilan; kim belgilagani yo'q.
    const late = named
      .filter(({ record }) => record?.status === 'LATE')
      .map(({ s, name, record }) => ({ studentId: s.id, name, inAt: record?.inAt ?? null }));
    return { ...header, schoolDay: true, counts, missing, late };
  }

  /**
   * Butun maktab bo'yicha bugun kechikkan yoki kelmagan o'quvchilar (D04 «Kechikdi · 14», «Kelmadi · 21»): sinf, keyin ism
   * tartibida, sahifalab. Sinflar hisoblagichi bilan bir xil to'plam: doiradagi, bugun darsi bor sinflarning arxivda
   * bo'lmagan o'quvchilari.
   */
  async students(actor: SchoolActor, raw: unknown) {
    assertCan(actor, 'attendance.view');
    assertCan(actor, 'students.view');
    const query = parseOrThrow(studentListSchema, raw ?? {});
    const now = this.clock.now();
    const date = tashkentDay(now);
    const allowed = allowedClassIds(actor, 'attendance.view');
    const [classes, holidays] = await Promise.all([
      this.prisma.schoolClass.findMany({
        where: { schoolId: actor.schoolId, ...(allowed && { id: { in: allowed } }) },
        select: { id: true, name: true, grade: true, letter: true, shift: { select: { weekdays: true } } },
      }),
      loadHolidays(this.prisma, actor.schoolId),
    ]);
    const dayClasses = new Map(classes.filter((c) => isSchoolDay(date, c.shift, holidays)).map((c) => [c.id, c]));
    const records =
      dayClasses.size === 0
        ? []
        : await this.prisma.schoolAttendance.findMany({
            where: { schoolId: actor.schoolId, date, status: query.status, student: { archived: false, classId: { in: [...dayClasses.keys()] } } },
            select: { status: true, inAt: true, student: { select: { id: true, firstName: true, lastName: true, classId: true } } },
          });
    const rows = records
      .flatMap((r) => {
        const cls = r.student.classId ? dayClasses.get(r.student.classId) : undefined;
        return cls ? [{ record: r, cls, name: studentName(r.student) }] : [];
      })
      .sort((a, b) => compareClasses(a.cls, b.cls) || compareUz(a.name, b.name));
    const page = pageOf(rows, query.page, query.limit);
    const reach = await loadParentReach(this.prisma, page.items.map(({ record }) => record.student.id), date);
    return {
      generatedAt: now.toISOString(),
      date,
      status: query.status,
      ...page,
      items: page.items.map(({ record, cls, name }) => ({
        studentId: record.student.id,
        name,
        classId: cls.id,
        className: cls.name,
        status: record.status,
        inAt: record.inAt,
        ...reach(record.student.id),
      })),
    };
  }

  /**
   * Oldingi o'quv kunining XUDDI SHU SOATIDAGI hisoblagichlari (D03 trendi): [classIds] dan shu kuni darsi bo'lgan sinflar
   * o'quvchilari, yozuvlar o'sha paytdagi holatda (yaratilgan payt va tuzatishlar tarixidan). Kun topilmasa — `null`.
   */
  async previousDayCounts(actor: SchoolActor, now: Date, classIds: readonly string[]): Promise<PreviousDayCounts | null> {
    if (classIds.length === 0) return null;
    const today = tashkentDay(now);
    const [classes, holidays] = await Promise.all([
      this.prisma.schoolClass.findMany({
        where: { schoolId: actor.schoolId, id: { in: [...classIds] } },
        select: { id: true, shift: { select: { weekdays: true } } },
      }),
      loadHolidays(this.prisma, actor.schoolId),
    ]);
    const date = previousSchoolDay(today, classes.map((c) => c.shift), holidays);
    if (date === null) return null;
    const dayClassIds = classes.filter((c) => isSchoolDay(date, c.shift, holidays)).map((c) => c.id);
    const students = await this.prisma.schoolStudent.findMany({
      where: { schoolId: actor.schoolId, archived: false, classId: { in: dayClassIds } },
      select: { id: true },
    });
    const ids = students.map((s) => s.id);
    const records = await this.prisma.schoolAttendance.findMany({
      where: { schoolId: actor.schoolId, date, studentId: { in: ids } },
      select: { studentId: true, createdAt: true, status: true, corrections: { select: { at: true, from: true } } },
    });
    const history = new Map<string, StatusHistory>(records.map((r) => [r.studentId, r]));
    return { date, counts: countsAt(ids, history, sameClockOn(date, today, now)) };
  }
}
