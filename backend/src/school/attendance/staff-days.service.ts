// Xodimlar davomati: kiosk karta tegishi (keldi / ketdi / qaytdi), kunlik holat, oylik tabel,
// qo'lda tuzatish (karta unutilgan, sababli kun) va xodimning o'z tarixi. Ruxsat: ko'rish —
// `staffTime.view` (direktor, admin, buxgalter); tuzatish — `staffTime.manage`; o'z tarixi — har kim.
// Xodim kartasi ota-onaga xabar yubormaydi va School Mode'ga ta'sir qilmaydi.

import { Injectable } from '@nestjs/common';
import { Prisma, SchoolStaffDay } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { isoWeekday, tashkentDay } from '../../common/time/tashkent';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { scopeOf, staffScopeSelect } from '../auth/staff-scope';
import { SchoolAuditService } from '../common/school-audit.service';
import { invalid, notFound } from '../common/school-errors';
import { msg, parseOrThrow } from '../common/school-zod';
import { AttendanceClock, dateRange, hhmmToMinutes, minutesToHhmm, monthBounds, tashkentHhmm, tashkentMinute } from './attendance-time';
import { calendarDateSchema, staffDayCorrectSchema, staffDayQuerySchema, staffMonthQuerySchema } from './cards.schemas';
import { expectedArrival, isInside, nextTap, StaffDayTimes, summarizeMonth, workedMinutes } from './staff-time';

/** Kirish/chiqishdan keyin shu xodimning kartasi 1 daqiqa qayta hisoblanmaydi (ikki marta o'qish). */
export const STAFF_TAP_COOLDOWN_MS = 60_000;

type Db = Prisma.TransactionClient | PrismaService;
type Shift = { id: string; start: string; weekdays: number[] };

/** Xodim va uning ish sinflari (faol dars yuklamasi va rahbarlik — `staff-scope.ts`); kun har so'rovda olinadi. */
const staffSelect = () =>
  ({ id: true, fullName: true, position: true, role: true, portrait: true, createdAt: true, ...staffScopeSelect() }) satisfies Prisma.SchoolStaffSelect;
type StaffForTime = Prisma.SchoolStaffGetPayload<{ select: ReturnType<typeof staffSelect> }>;

/** Xodim ishlaydigan sinflar: dars beradigan va rahbar bo'lgan sinflar (smena shundan olinadi). */
function workClassIds(row: Parameters<typeof scopeOf>[0]): string[] {
  const { teachingClassIds, homeroomClassIds } = scopeOf(row);
  return [...new Set([...teachingClassIds, ...homeroomClassIds])];
}

/**
 * Kun bo'yicha holat: ichkarida, ketgan, sababli, kelmagan, hali vaqti bor, dam olish yoki karta yo'q
 * (hali karta berilmagan — «kelmadi» deyilmaydi: ma'lumot yo'q, tabel buzilmasin).
 */
export type StaffDayState = 'IN' | 'LEFT' | 'EXCUSED' | 'ABSENT' | 'WAITING' | 'OFF' | 'NO_CARD';

export function toStaffDayView(day: SchoolStaffDay) {
  return {
    date: day.date,
    status: day.status,
    inAt: day.inAt,
    outAt: day.outAt,
    inside: isInside(day),
    lateMinutes: day.lateMinutes,
    workedMinutes: workedMinutes(day),
    source: day.source,
    excuse: day.excuse,
    note: day.note,
  };
}

function dayState(
  day: StaffDayTimes | undefined,
  expected: number | null,
  date: string,
  today: string,
  nowMinute: number,
  trackedSince: string | null,
): StaffDayState {
  if (day?.status === 'EXCUSED') return 'EXCUSED';
  if (day?.inAt) return isInside(day) ? 'IN' : 'LEFT';
  if (expected === null) return 'OFF';
  if (!trackedSince || date < trackedSince) return 'NO_CARD';
  if (date < today || (date === today && nowMinute > expected)) return 'ABSENT';
  return 'WAITING';
}

/** Oraliq uchun umumiy ma'lumot: xodimlar, smenalar, bayramlar, kechikish qoidasi, kunlar. */
interface RangeContext {
  staff: StaffForTime[];
  lead: number;
  holidays: Set<string>;
  shiftsOf: (staff: StaffForTime) => Shift[];
  days: Map<string, Map<string, SchoolStaffDay>>;
  cards: Map<string, { number: string; status: string }>;
  /** Xodim birinchi kartasini olgan kun — shundan boshlab «kelmadi» hisoblanadi; kartasi bo'lmagan — null. */
  trackedSince: Map<string, string>;
}

@Injectable()
export class StaffDaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
  ) {}

  /**
   * Kiosk: xodim kartasi tegildi. Natija — IN (keldi / qaytdi), OUT (ketdi) yoki NONE (1 daqiqa ichida qayta).
   * Tegish jurnali shu tranzaksiyada yoziladi: o'qigich kartani ikki marta o'qisa, ikkinchisi qulfdan keyin
   * birinchisini ko'radi va «keldi» darhol «ketdi»ga aylanmaydi.
   */
  async tap(
    schoolId: string,
    staff: { id: string },
    tappedAt: Date,
    log: { cardId: string; uid: string; kioskId: string; actorStaffId: string; suspicious: boolean },
  ) {
    const date = tashkentDay(tappedAt);
    const hhmm = tashkentHhmm(tappedAt);
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`staff-day:${staff.id}`}, 0))`;
      const existing = await tx.schoolStaffDay.findUnique({ where: { staffId_date: { staffId: staff.id, date } } });
      const recent = await tx.schoolCardTap.findFirst({
        where: { holderStaffId: staff.id, result: { in: ['IN', 'OUT'] }, tappedAt: { gt: new Date(tappedAt.getTime() - STAFF_TAP_COOLDOWN_MS), lte: tappedAt } },
        select: { id: true },
      });
      const writeLog = (result: 'IN' | 'OUT' | 'NONE') =>
        tx.schoolCardTap.create({
          data: {
            schoolId,
            tappedAt,
            cardId: log.cardId,
            studentId: null,
            holderStaffId: staff.id,
            uid: log.uid,
            result,
            suspicious: log.suspicious,
            kioskId: log.kioskId,
            staffId: log.actorStaffId,
          },
        });
      if (recent) {
        await writeLog('NONE');
        return { result: 'NONE' as const, day: existing };
      }
      const expected = existing?.inAt ? null : await this.expectedFor(tx, schoolId, await this.workClassesOf(tx, staff.id), date);
      const { result, patch } = nextTap(existing, hhmm, expected);
      const day = existing
        ? await tx.schoolStaffDay.update({ where: { id: existing.id }, data: { ...patch, ...(!existing.inAt && { source: 'CARD' }) } })
        : await tx.schoolStaffDay.create({
            data: { schoolId, staffId: staff.id, date, source: 'CARD', status: patch.status ?? 'PRESENT', inAt: patch.inAt, lastInAt: patch.lastInAt, lateMinutes: patch.lateMinutes ?? 0 },
          });
      await writeLog(result);
      return { result, day };
    });
  }

  /** Kunlik holat (standart — bugun): har bir faol xodim, kutilgan kelish vaqti va yig'indi. */
  async day(actor: SchoolActor, query: unknown) {
    assertCan(actor, 'staffTime.view');
    const today = tashkentDay(this.clock.now());
    const date = parseOrThrow(staffDayQuerySchema, query ?? {}).date ?? today;
    const ctx = await this.context(actor.schoolId, date, date);
    const nowMinute = tashkentMinute(this.clock.now());
    const items = ctx.staff.map((s) => {
      const day = ctx.days.get(s.id)?.get(date);
      const expected = expectedArrival(date, ctx.shiftsOf(s), ctx.holidays, ctx.lead);
      return {
        staffId: s.id,
        fullName: s.fullName,
        position: s.position,
        role: s.role,
        portrait: s.portrait,
        card: ctx.cards.get(s.id) ?? null,
        expectedAt: expected === null ? null : minutesToHhmm(expected),
        state: dayState(day, expected, date, today, nowMinute, ctx.trackedSince.get(s.id) ?? null),
        day: day ? toStaffDayView(day) : null,
      };
    });
    const count = (state: StaffDayState) => items.filter((i) => i.state === state).length;
    return {
      date,
      today,
      leadMinutes: ctx.lead,
      summary: {
        total: items.length,
        present: count('IN') + count('LEFT'),
        late: items.filter((i) => (i.day?.lateMinutes ?? 0) > 0 && i.day?.status === 'LATE').length,
        inside: count('IN'),
        left: count('LEFT'),
        excused: count('EXCUSED'),
        absent: count('ABSENT'),
        waiting: count('WAITING'),
        off: count('OFF'),
        noCard: count('NO_CARD'),
      },
      items,
    };
  }

  /** Oylik tabel (standart — joriy oy). */
  async month(actor: SchoolActor, query: unknown) {
    assertCan(actor, 'staffTime.view');
    return this.monthView(actor.schoolId, parseOrThrow(staffMonthQuerySchema, query ?? {}).month);
  }

  /** Xodimning o'z oyi (ruxsat talab qilinmaydi — faqat o'zi). */
  async mine(actor: SchoolActor, query: unknown) {
    const view = await this.monthView(actor.schoolId, parseOrThrow(staffMonthQuerySchema, query ?? {}).month, actor.staffId);
    return { month: view.month, today: view.today, dates: view.dates, row: view.rows[0] ?? null };
  }

  /** Qo'lda tuzatish: vaqtlar (karta unutilgan), sababli kun yoki yozuvni o'chirish. Bugundan keyingi kun — yo'q. */
  async correct(actor: SchoolActor, staffId: string, rawDate: string, input: unknown) {
    assertCan(actor, 'staffTime.manage');
    const date = parseOrThrow(calendarDateSchema, rawDate);
    if (date > tashkentDay(this.clock.now())) throw invalid(`date: ${msg.date}`);
    const data = parseOrThrow(staffDayCorrectSchema, input);
    const staff = await this.prisma.schoolStaff.findFirst({ where: { id: staffId, schoolId: actor.schoolId }, select: staffSelect() });
    if (!staff) throw notFound(staffId);
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`staff-day:${staff.id}`}, 0))`;
      const before = await tx.schoolStaffDay.findUnique({ where: { staffId_date: { staffId: staff.id, date } } });
      let saved: SchoolStaffDay | null = null;
      let detail: string;
      if (data.kind === 'CLEAR') {
        if (before) await tx.schoolStaffDay.delete({ where: { id: before.id } });
        detail = "yozuv o'chirildi";
      } else {
        const fields =
          data.kind === 'EXCUSED'
            ? { status: 'EXCUSED' as const, inAt: null, outAt: null, lastInAt: null, lateMinutes: 0, excuse: data.excuse, note: data.note ?? null }
            : await this.timesFields(tx, actor.schoolId, workClassIds(staff), date, data);
        const common = { ...fields, source: 'MANUAL' as const, updatedById: actor.staffId };
        saved = await tx.schoolStaffDay.upsert({
          where: { staffId_date: { staffId: staff.id, date } },
          update: common,
          create: { schoolId: actor.schoolId, staffId: staff.id, date, ...common },
        });
        detail = data.kind === 'EXCUSED' ? `sababli (${data.excuse})` : `${data.inAt}${data.outAt ? `–${data.outAt}` : ''}`;
      }
      await this.audit.write(
        actor,
        {
          module: 'STAFF',
          action: 'staffTime.correct',
          summary: `Xodim davomati tuzatildi: ${staff.fullName}, ${date} — ${detail}`,
          entityId: staff.id,
          before: before ? toStaffDayView(before) : null,
          after: saved ? toStaffDayView(saved) : null,
          params: { name: staff.fullName, date, kind: data.kind },
        },
        tx,
      );
      return saved ? toStaffDayView(saved) : null;
    });
  }

  // ── Ichki ──────────────────────────────────────────────────────────

  private async timesFields(
    db: Db,
    schoolId: string,
    classIds: readonly string[],
    date: string,
    data: { inAt: string; outAt?: string; note?: string },
  ) {
    const expected = await this.expectedFor(db, schoolId, classIds, date);
    const lateMinutes = expected === null ? 0 : Math.max(0, hhmmToMinutes(data.inAt) - expected);
    return {
      status: lateMinutes > 0 ? ('LATE' as const) : ('PRESENT' as const),
      inAt: data.inAt,
      lastInAt: data.inAt,
      outAt: data.outAt ?? null,
      lateMinutes,
      excuse: null,
      note: data.note ?? null,
    };
  }

  private async monthView(schoolId: string, month: string | undefined, onlyStaffId?: string) {
    const today = tashkentDay(this.clock.now());
    const key = month ?? today.slice(0, 7);
    const { first, last } = monthBounds(key);
    const ctx = await this.context(schoolId, first, last, onlyStaffId);
    const dates = dateRange(first, last);
    const rows = ctx.staff.map((s) => {
      // «Kelmadi» — faqat xodim ishga kelgan va karta olgan kundan keyingi ish kunlarida.
      const tracked = ctx.trackedSince.get(s.id);
      const since = tracked && tracked > tashkentDay(s.createdAt) ? tracked : tashkentDay(s.createdAt);
      const workdays = tracked ? dates.filter((d) => d >= since && expectedArrival(d, ctx.shiftsOf(s), ctx.holidays, 0) !== null) : [];
      const mine = ctx.days.get(s.id) ?? new Map<string, SchoolStaffDay>();
      return {
        staffId: s.id,
        fullName: s.fullName,
        position: s.position,
        role: s.role,
        workdays,
        days: Object.fromEntries([...mine].map(([d, day]) => [d, toStaffDayView(day)])),
        totals: summarizeMonth(mine, workdays, today),
      };
    });
    return {
      month: key,
      today,
      dates: dates.map((d) => ({ date: d, weekday: isoWeekday(d), holiday: ctx.holidays.has(d) })),
      rows,
    };
  }

  private async context(schoolId: string, from: string, to: string, onlyStaffId?: string): Promise<RangeContext> {
    const [school, shifts, classes, holidays, dayRows, cards] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({ where: { id: schoolId }, select: { staffArrivalLeadMinutes: true } }),
      this.prisma.schoolShift.findMany({ where: { schoolId }, select: { id: true, start: true, weekdays: true } }),
      this.prisma.schoolClass.findMany({ where: { schoolId }, select: { id: true, shiftId: true } }),
      this.prisma.schoolHoliday.findMany({ where: { schoolId, date: { gte: from, lte: to } }, select: { date: true } }),
      this.prisma.schoolStaffDay.findMany({ where: { schoolId, date: { gte: from, lte: to }, ...(onlyStaffId && { staffId: onlyStaffId }) } }),
      this.prisma.schoolStaffCard.findMany({ where: { schoolId }, select: { staffId: true, number: true, status: true, issuedAt: true } }),
    ]);
    const withDays = [...new Set(dayRows.map((d) => d.staffId))];
    const staff = await this.prisma.schoolStaff.findMany({
      where: onlyStaffId ? { id: onlyStaffId, schoolId } : { schoolId, OR: [{ active: true }, { id: { in: withDays } }] },
      select: staffSelect(),
      orderBy: { fullName: 'asc' },
    });
    const shiftById = new Map(shifts.map((s) => [s.id, s]));
    const shiftOfClass = new Map(classes.map((c) => [c.id, c.shiftId]));
    const days = new Map<string, Map<string, SchoolStaffDay>>();
    for (const d of dayRows) {
      const mine = days.get(d.staffId) ?? new Map<string, SchoolStaffDay>();
      mine.set(d.date, d);
      days.set(d.staffId, mine);
    }
    return {
      staff,
      lead: school.staffArrivalLeadMinutes,
      holidays: new Set(holidays.map((h) => h.date)),
      shiftsOf: (s) => shiftsForStaff(workClassIds(s), shiftOfClass, shiftById, shifts),
      days,
      cards: new Map(cards.filter((c) => c.status === 'ACTIVE').map((c) => [c.staffId, { number: c.number, status: c.status }])),
      trackedSince: cards.reduce((acc, c) => {
        const day = tashkentDay(c.issuedAt);
        const prev = acc.get(c.staffId);
        if (!prev || day < prev) acc.set(c.staffId, day);
        return acc;
      }, new Map<string, string>()),
    };
  }

  /** Kiosk tegishi uchun: xodimning ish sinflari (karta so'rovi sinflarni yuklamaydi). */
  private async workClassesOf(db: Db, staffId: string): Promise<string[]> {
    const row = await db.schoolStaff.findUniqueOrThrow({ where: { id: staffId }, select: staffScopeSelect() });
    return workClassIds(row);
  }

  private async expectedFor(db: Db, schoolId: string, classIds: readonly string[], date: string): Promise<number | null> {
    const [school, shifts, classRows, holiday] = await Promise.all([
      db.school.findUniqueOrThrow({ where: { id: schoolId }, select: { staffArrivalLeadMinutes: true } }),
      db.schoolShift.findMany({ where: { schoolId }, select: { id: true, start: true, weekdays: true } }),
      db.schoolClass.findMany({ where: { schoolId, id: { in: [...classIds] } }, select: { id: true, shiftId: true } }),
      db.schoolHoliday.findUnique({ where: { schoolId_date: { schoolId, date } } }),
    ]);
    const mine = shiftsForStaff(
      classIds,
      new Map(classRows.map((c) => [c.id, c.shiftId])),
      new Map(shifts.map((s) => [s.id, s])),
      shifts,
    );
    return expectedArrival(date, mine, new Set(holiday ? [date] : []), school.staffArrivalLeadMinutes);
  }
}

/** Xodim smenalari: ish sinflarining (dars yuklamasi, rahbarlik) smenalari; sinfi yo'q (admin, navbatchi…) — maktabning hamma smenasi. */
function shiftsForStaff(
  classIds: readonly string[],
  shiftOfClass: ReadonlyMap<string, string>,
  shiftById: ReadonlyMap<string, Shift>,
  all: Shift[],
): Shift[] {
  const own = [...new Set(classIds.map((id) => shiftOfClass.get(id)).filter((v): v is string => Boolean(v)))]
    .map((id) => shiftById.get(id))
    .filter((s): s is Shift => Boolean(s));
  return own.length > 0 ? own : all;
}
