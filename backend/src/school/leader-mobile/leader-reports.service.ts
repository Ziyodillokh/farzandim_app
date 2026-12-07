// Rahbar telefoni — «Hisobotlar» (TZ U61): hafta / oy / chorak hisoboti (panel hisobotining o'sha hisob-kitobi),
// e'tibor talab sinflar va audit (telefon va paneldagi har amal, kanali bilan). Kayfiyat — faqat umumiy, 10 dan kam
// javobda ko'rinmaydi. Excel fayli serverda yasalmaydi: ilova ekrandagi ma'lumotdan o'zi yasaydi.

import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { SchoolActor } from '../auth/school-actor';
import { isoDateSchema, parseOrThrow } from '../common/school-zod';
import { AttendanceClock } from '../attendance/attendance-time';
import { AuditService } from '../audit/audit.service';
import { ReportsService } from '../insights/reports.service';
import { LEADER_PERIODS, leaderPeriod } from './leader-period';
import { attentionClasses, leaderCare, toLeaderAuditEntry } from './leader-views';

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
    const summary = await this.reports.summary(actor, period, { careOverall: true });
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
    };
  }

  /** Audit — panel bilan bir xil filtr va ko'rinish cheklovi; telefonga oldin / keyin nusxalarisiz. */
  async auditLog(actor: SchoolActor, raw: Record<string, unknown>) {
    const page = await this.audit.listRows(actor, raw);
    return { ...page, items: page.items.map(toLeaderAuditEntry) };
  }
}
