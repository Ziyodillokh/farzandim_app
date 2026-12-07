// Xodim pushlari dispetcheri (TZ P18, U41–U43) — har daqiqada (Asia/Tashkent). Har maktab alohida (bir maktab xatosi yoki
// ko'p kutayotgan elementi boshqalarini to'xtatmaydi; shoshilinchlar birinchi); har xodimga sof qoida
// (`staff-push-rules.ts`): darhol / dars tugashini kutish / yig'maga. Element `UPDATE … RETURNING` bilan «egallanadi» —
// ikki server nusxasi yoki takroriy tick bir pushni ikki marta yubormaydi. FCM vaqtinchalik xatosida element navbatga
// qaytadi (keyingi daqiqada qayta); telefoni ulanmagan xodimniki tashlanadi. `dispatchDue(now)` — testlar uchun.

import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma, SchoolStaffPushQueue } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { TASHKENT_TZ, tashkentDay, tashkentDayRange } from '../../common/time/tashkent';
import { StaffPushService } from '../mobile/staff-push.service';
import { tashkentInstant, tashkentMinute } from '../school-mode/school-mode-time';
import { isQuiet, NotifyPolicy, NotifyPrefs, parsePrefs } from './notify-policy';
import { loadNotifyPolicy } from './notify-policy.service';
import { inAnyWindow, lessonWindowsOf } from './staff-lessons';
import { staffDigestPayload, staffPushPayload } from './staff-push.i18n';
import { decide, HoldReason, inDigest } from './staff-push-rules';

/** Bir aylanishda bir maktabdan ko'pi bilan shuncha kutayotgan element (shoshilinchlar birinchi; qolgani — keyingi daqiqada). */
const SCHOOL_BATCH = 200;
/** Vaqtinchalik FCM xatosida shuncha vaqtgacha qayta urinadi; keyin element tashlanadi (eskirgan push foydasiz). */
const MAX_RETRY_AGE_MS = 6 * 60 * 60 * 1000;
/** Barcha elementlar shuncha kundan keyin o'chiriladi. */
const RETENTION_DAYS = 30;
/** Darsi bo'lmagan kuni uy ishlari yig'masi shu paytda (TZ U24: «1-smenada odatda 15:00»). */
const DEFAULT_RELEASE_MINUTE = 15 * 60;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface StaffDispatchSummary {
  sent: number;
  held: number;
  digests: number;
}

type QueueItem = SchoolStaffPushQueue;
type Delivery = 'SENT' | 'RETRY' | 'DROPPED';

interface StaffState {
  prefs: NotifyPrefs;
  quiet: boolean;
  inLesson: boolean;
  /** Uy ishlari yig'masining bugungi chiqarish payti (oxirgi dars tugashi, darsi bo'lmasa 15:00), daqiqa. */
  releaseMinute: number;
}

const emptySummary = (): StaffDispatchSummary => ({ sent: 0, held: 0, digests: 0 });

@Injectable()
export class StaffPushDispatcher {
  private readonly logger = new Logger(StaffPushDispatcher.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: StaffPushService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE, { name: 'school-staff-push', timeZone: TASHKENT_TZ })
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.dispatchDue(new Date());
    } catch (error) {
      this.logger.error(`xodim pushlari dispatch xatosi: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }

  @Cron('0 45 3 * * *', { name: 'school-staff-push-purge', timeZone: TASHKENT_TZ })
  async purge(now: Date = new Date()): Promise<number> {
    const { count } = await this.prisma.schoolStaffPushQueue.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - RETENTION_DAYS * DAY_MS) } },
    });
    return count;
  }

  async dispatchDue(now: Date = new Date()): Promise<StaffDispatchSummary> {
    const schools = await this.prisma.schoolStaffPushQueue.groupBy({ by: ['schoolId'], where: { status: { in: ['PENDING', 'HELD'] } } });
    const total = emptySummary();
    for (const { schoolId } of schools) {
      try {
        const summary = await this.dispatchSchool(schoolId, now);
        total.sent += summary.sent;
        total.held += summary.held;
        total.digests += summary.digests;
      } catch (error) {
        this.logger.error(`xodim pushlari: maktab ${schoolId} — ${String(error)}`);
      }
    }
    return total;
  }

  private async dispatchSchool(schoolId: string, now: Date): Promise<StaffDispatchSummary> {
    const day = tashkentDay(now);
    const minute = tashkentMinute(now);
    const [pending, heldStaff, policy, holiday] = await Promise.all([
      this.prisma.schoolStaffPushQueue.findMany({
        where: { schoolId, status: 'PENDING' },
        orderBy: [{ urgency: 'asc' }, { createdAt: 'asc' }],
        take: SCHOOL_BATCH,
      }),
      this.prisma.schoolStaffPushQueue.groupBy({ by: ['staffId'], where: { schoolId, status: 'HELD' } }),
      loadNotifyPolicy(this.prisma, schoolId),
      this.prisma.schoolHoliday.findFirst({ where: { schoolId, date: day } }),
    ]);
    const staffIds = [...new Set([...pending.map((p) => p.staffId), ...heldStaff.map((h) => h.staffId)])];
    const states = await this.staffStates(schoolId, staffIds, policy, day, minute, holiday);
    const awake = staffIds.filter((id) => !states.get(id)?.quiet);
    const [sentCounts, afterLessonsSent, held, classNames] = await Promise.all([
      this.sentToday(awake, day),
      this.afterLessonsSentToday(awake, day),
      this.digestCandidates(schoolId, awake.filter((id) => !states.get(id)?.inLesson)),
      this.classNames(schoolId, pending),
    ]);

    const summary = emptySummary();
    for (const staffId of staffIds) {
      const state = states.get(staffId);
      if (!state) continue;
      let sent = sentCounts.get(staffId) ?? 0;
      let afterLessonsDone = afterLessonsSent.has(staffId);
      for (const item of pending.filter((p) => p.staffId === staffId)) {
        const release = tashkentInstant(day, state.releaseMinute);
        const decision = decide(
          { urgency: item.urgency, createdBeforeRelease: item.createdAt < release },
          {
            quiet: state.quiet,
            inLesson: state.inLesson,
            urgentDuringQuiet: state.prefs.urgentDuringQuiet ?? false,
            sentToday: sent,
            releasePassed: minute >= state.releaseMinute,
            afterLessonsSentToday: afterLessonsDone,
          },
        );
        if (decision === 'SEND') {
          const delivered = (await this.send(item, classNames.get(item.classId ?? '') ?? null, now)) === 'SENT';
          if (delivered) summary.sent += 1;
          if (delivered && item.urgency === 'NEXT_BREAK') sent += 1;
          if (delivered && item.urgency === 'AFTER_LESSONS') afterLessonsDone = true;
        } else if (decision !== 'WAIT') {
          summary.held += await this.hold(item, decision === 'HOLD_QUIET' ? 'QUIET' : 'CAP', now);
        }
      }
      const due = (held.get(staffId) ?? []).filter((h) =>
        inDigest({ holdReason: h.holdReason ?? 'QUIET', heldDay: tashkentDay(h.heldAt ?? h.createdAt) }, { quiet: state.quiet, inLesson: state.inLesson, day }),
      );
      if (due.length > 0 && (await this.digest(staffId, due, now)) === 'SENT') summary.digests += 1;
    }
    return summary;
  }

  /** Sokin vaqt avval hisoblanadi; dars oynalari faqat sokin vaqtda bo'lmaganlar uchun so'raladi. */
  private async staffStates(
    schoolId: string,
    staffIds: readonly string[],
    policy: NotifyPolicy,
    day: string,
    minute: number,
    holiday: { date: string; name: string } | null,
  ): Promise<Map<string, StaffState>> {
    const rows = await this.prisma.schoolStaff.findMany({ where: { id: { in: [...staffIds] } }, select: { id: true, notifyPrefs: true } });
    const base = rows.map((r) => {
      const prefs = parsePrefs(r.notifyPrefs);
      return { id: r.id, prefs, quiet: isQuiet(policy, prefs, day, minute, holiday !== null) };
    });
    const holidays = new Map(holiday ? [[holiday.date, holiday.name]] : []);
    const windows = await lessonWindowsOf(this.prisma, schoolId, base.filter((b) => !b.quiet).map((b) => b.id), day, holidays);
    return new Map(
      base.map((b) => [
        b.id,
        {
          prefs: b.prefs,
          quiet: b.quiet,
          inLesson: !b.quiet && inAnyWindow(windows.get(b.id), minute),
          releaseMinute: Math.max(0, ...(windows.get(b.id) ?? []).map((w) => w.end)) || DEFAULT_RELEASE_MINUTE,
        },
      ]),
    );
  }

  /** Bugun yuborilgan shoshilinch bo'lmagan pushlar (kunlik chegara uchun). */
  private async sentToday(staffIds: readonly string[], day: string): Promise<Map<string, number>> {
    if (staffIds.length === 0) return new Map();
    const rows = await this.prisma.schoolStaffPushQueue.groupBy({
      by: ['staffId'],
      where: { staffId: { in: [...staffIds] }, urgency: 'NEXT_BREAK', status: 'SENT', sentAt: tashkentDayRange(day) },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.staffId, r._count._all]));
  }

  /** Bugun uy ishlari yig'masi (AFTER_LESSONS) allaqachon ketgan xodimlar — kuniga bir marta (U24). */
  private async afterLessonsSentToday(staffIds: readonly string[], day: string): Promise<Set<string>> {
    if (staffIds.length === 0) return new Set();
    const rows = await this.prisma.schoolStaffPushQueue.groupBy({
      by: ['staffId'],
      where: { staffId: { in: [...staffIds] }, urgency: 'AFTER_LESSONS', status: 'SENT', sentAt: tashkentDayRange(day) },
    });
    return new Set(rows.map((r) => r.staffId));
  }

  /** Yig'ma bo'lishi mumkin bo'lgan xodimlarning ushlab turilganlari — maktab bo'yicha bitta so'rov. */
  private async digestCandidates(schoolId: string, staffIds: readonly string[]): Promise<Map<string, QueueItem[]>> {
    if (staffIds.length === 0) return new Map();
    const rows = await this.prisma.schoolStaffPushQueue.findMany({
      where: { schoolId, staffId: { in: [...staffIds] }, status: 'HELD' },
      orderBy: { createdAt: 'asc' },
    });
    const byStaff = new Map<string, QueueItem[]>();
    for (const row of rows) byStaff.set(row.staffId, [...(byStaff.get(row.staffId) ?? []), row]);
    return byStaff;
  }

  /** Egallaydi (eng so'nggi `count` / `data` bilan) va yuboradi; natijaga ko'ra yuborilgan / qaytarilgan / tashlangan. */
  private async send(item: QueueItem, className: string | null, now: Date): Promise<Delivery | null> {
    const claimed = await this.prisma.$queryRaw<{ count: number; data: Prisma.JsonValue }[]>`
      UPDATE "school_staff_push_queue" SET "status" = 'SENT', "sent_at" = ${now}, "updated_at" = now()
      WHERE "id" = ${item.id} AND "status" = 'PENDING'
      RETURNING "count", "data"`;
    const row = claimed[0];
    if (!row) return null;
    const data = { ...((row.data ?? {}) as Record<string, string>), ...(item.classId && { classId: item.classId }) };
    const outcome = await this.deliver(item.staffId, (lang) => staffPushPayload({ kind: item.kind, count: row.count, data }, className, lang));
    const delivery: Delivery = outcome === 'RETRY' && now.getTime() - item.createdAt.getTime() > MAX_RETRY_AGE_MS ? 'DROPPED' : outcome;
    if (delivery === 'RETRY') await this.setStatus([item.id], 'SENT', { status: 'PENDING', sentAt: null });
    if (delivery === 'DROPPED') await this.setStatus([item.id], 'SENT', { status: 'DROPPED' });
    return delivery;
  }

  private async hold(item: QueueItem, reason: HoldReason, now: Date): Promise<number> {
    const { count } = await this.prisma.schoolStaffPushQueue.updateMany({
      where: { id: item.id, status: 'PENDING' },
      data: { status: 'HELD', holdReason: reason, heldAt: now },
    });
    return count;
  }

  /** Ertalabki yig'ma: faqat SHU nusxa egallagan elementlar sanaladi; xatoda ular yana kutishga qaytadi. */
  private async digest(staffId: string, due: readonly QueueItem[], now: Date): Promise<Delivery | null> {
    const claimed = await this.prisma.$queryRaw<{ id: string; kind: string; count: number }[]>`
      UPDATE "school_staff_push_queue" SET "status" = 'DIGESTED', "sent_at" = ${now}, "updated_at" = now()
      WHERE "id" IN (${Prisma.join(due.map((d) => d.id))}) AND "status" = 'HELD'
      RETURNING "id", "kind", "count"`;
    if (claimed.length === 0) return null;
    const counts = new Map<string, number>();
    for (const c of claimed) counts.set(c.kind, (counts.get(c.kind) ?? 0) + c.count);
    const delivery = await this.deliver(staffId, (lang) => staffDigestPayload(counts, lang));
    const ids = claimed.map((c) => c.id);
    if (delivery === 'RETRY') await this.setStatus(ids, 'DIGESTED', { status: 'HELD', sentAt: null });
    if (delivery === 'DROPPED') await this.setStatus(ids, 'DIGESTED', { status: 'DROPPED' });
    return delivery;
  }

  private async deliver(staffId: string, payloadFor: Parameters<StaffPushService['deliverToStaff']>[1]): Promise<Delivery> {
    try {
      const result = await this.push.deliverToStaff(staffId, payloadFor);
      if (result.tokens === 0) return 'DROPPED';
      return result.sent > 0 ? 'SENT' : 'RETRY';
    } catch (error) {
      this.logger.warn(`xodim pushi yuborilmadi (qayta urinadi): ${String(error)}`);
      return 'RETRY';
    }
  }

  private async setStatus(ids: readonly string[], from: 'SENT' | 'DIGESTED', data: Prisma.SchoolStaffPushQueueUpdateManyMutationInput): Promise<void> {
    await this.prisma.schoolStaffPushQueue.updateMany({ where: { id: { in: [...ids] }, status: from }, data });
  }

  private async classNames(schoolId: string, items: readonly QueueItem[]): Promise<Map<string, string>> {
    const ids = [...new Set(items.flatMap((i) => (i.classId ? [i.classId] : [])))];
    if (ids.length === 0) return new Map();
    const classes = await this.prisma.schoolClass.findMany({ where: { schoolId, id: { in: ids } }, select: { id: true, name: true } });
    return new Map(classes.map((c) => [c.id, c.name]));
  }
}
