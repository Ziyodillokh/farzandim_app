// Rahbar telefoni — «Hisobotlar» (TZ U61): hafta / oy / chorak hisoboti (panel hisobotining o'sha hisob-kitobi),
// o'rtacha davomat oldingi teng davrga nisbatan, e'tibor talab sinflar va audit (telefon va paneldagi har amal, kanali
// bilan; «Sezgir» filtri). Kayfiyat — faqat umumiy, 10 dan kam javobda ko'rinmaydi. Excel fayli serverda yasalmaydi:
// ilova ekrandagi ma'lumotdan o'zi yasaydi.

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { roleHas } from '../auth/permissions';
import { SchoolActor } from '../auth/school-actor';
import { isoDateSchema, parseOrThrow } from '../common/school-zod';
import { AttendanceClock } from '../attendance/attendance-time';
import { AuditService } from '../audit/audit.service';
import { ReportsService } from '../insights/reports.service';
import { sensitiveAuditWhere } from './leader-audit-sensitive';
import { LEADER_PERIODS, LeaderPeriod, leaderPeriod, previousLeaderPeriod } from './leader-period';
import { attendanceTrend, LeaderAttendanceTrend } from './leader-report-trend';
import { attentionClasses, leaderAuditActorName, leaderCare, toLeaderAuditEntry } from './leader-views';

/**
 * «Ustoz kafolati» (U61): telefonda bitta xodimning amallarini ajratib bo'lmaydi — xodim bo'yicha filtr, ism bo'yicha
 * qidiruv va tartib so'rovdan olib tashlanadi (xato emas: eski ilova ham ishlayveradi).
 */
const LEADER_AUDIT_STRIPPED_QUERY: ReadonlySet<string> = new Set(['actorId', 'search']);

function leaderAuditQuery(raw: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(raw).filter(([key, value]) => !LEADER_AUDIT_STRIPPED_QUERY.has(key) && !(key === 'sortBy' && value === 'actor')),
  );
}

/** «Sezgir» filtri (D18): faqat `true` / `false` — boshqa qiymat 400 (jim e'tiborsiz qolmasin). */
const auditFlagsSchema = z.object({ sensitive: z.enum(['true', 'false']).optional() });

/** Rahbar telefonida kirish (AUTH) yozuvlari yo'q — bitta xodimning kirishlari kuzatilmaydi. */
const NOT_AUTH: Prisma.SchoolAuditLogWhereInput = { module: { not: 'AUTH' } };

const reportQuerySchema = z.object({
  period: z.enum(LEADER_PERIODS).default('WEEK'),
  // Haqiqiy kalendar sanasi (2026-02-30 kabi — 400, hisob-kitobgacha yetmaydi).
  date: isoDateSchema.refine((d) => {
    const parsed = new Date(`${d}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === d;
  }, 'errors.form.invalidDate').optional(),
});

@Injectable()
export class LeaderReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reports: ReportsService,
    private readonly audit: AuditService,
    private readonly clock: AttendanceClock,
  ) {}

  async report(actor: SchoolActor, raw: Record<string, unknown>) {
    const query = parseOrThrow(reportQuerySchema, raw);
    const school = await this.prisma.school.findUniqueOrThrow({ where: { id: actor.schoolId }, select: { quarters: true } });
    const period = leaderPeriod(query.period, query.date ?? tashkentDay(this.clock.now()), school.quarters);
    // Umumiy kayfiyat — faqat panelda ham ko'radigan rolga (direktor, admin); zavuch paneldagidan ko'pini telefonda ko'rmaydi.
    const summary = await this.reports.summary(actor, period, { careOverall: roleHas(actor.role, 'care.aggregate') });
    return {
      ...period,
      until: summary.until,
      schoolDays: summary.schoolDays,
      generatedAt: summary.generatedAt,
      attendance: summary.attendance,
      parents: summary.parents,
      schoolMode: summary.schoolMode,
      messages: summary.messages,
      learning: summary.learning,
      care: leaderCare(summary.care),
      attentionClasses: attentionClasses(summary.attendance, summary.parents),
      attendanceTrend: summary.attendance && summary.until ? await this.attendanceTrend(actor, period, summary.until, school.quarters) : null,
    };
  }

  /** O'rtacha davomat (0,1 aniqlikda) va oldingi teng davrga nisbatan farq. Oldingi davr butunlay o'tgan (joriydan oldin). */
  private async attendanceTrend(actor: SchoolActor, period: LeaderPeriod, until: string, quarters: unknown): Promise<LeaderAttendanceTrend | null> {
    const previous = previousLeaderPeriod(period, quarters);
    const [current, before] = await Promise.all([
      this.reports.attendanceCounts(actor.schoolId, period.first, until),
      previous ? this.reports.attendanceCounts(actor.schoolId, previous.first, previous.last) : null,
    ]);
    return attendanceTrend(current, previous && before ? { period: previous, counts: before } : null);
  }

  /**
   * Audit — panel ko'rinish cheklovi bilan; telefonga oldin / keyin nusxalarisiz. «Ustoz kafolati»: kirish (AUTH) yozuvlari
   * yo'q, xodim bo'yicha filtr / qidiruv yo'q, oddiy xodim — ismi emas, roli (`leaderAuditActorName`). `sensitive=true` —
   * faqat yuqori xavfli amallar (`SENSITIVE_AUDIT_RULES`), kanal filtri bilan birga ishlaydi.
   */
  async auditLog(actor: SchoolActor, raw: Record<string, unknown>) {
    const { sensitive } = parseOrThrow(auditFlagsSchema, raw);
    const scope = sensitive === 'true' ? { AND: [NOT_AUTH, sensitiveAuditWhere()] } : NOT_AUTH;
    const page = await this.audit.listRows(actor, leaderAuditQuery(raw), scope);
    const actorIds = [...new Set(page.items.flatMap((a) => (a.actorId ? [a.actorId] : [])))];
    const staff = actorIds.length
      ? await this.prisma.schoolStaff.findMany({ where: { schoolId: actor.schoolId, id: { in: actorIds } }, select: { id: true, role: true } })
      : [];
    const roles = new Map(staff.map((s) => [s.id, s.role]));
    return { ...page, items: page.items.map((a) => toLeaderAuditEntry(a, leaderAuditActorName(a, a.actorId ? roles.get(a.actorId) : undefined))) };
  }
}
