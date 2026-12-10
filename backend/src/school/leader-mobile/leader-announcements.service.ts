// Rahbar telefonidan e'lon (TZ U56): butun maktab yoki sinflar (vasiylarga, ixtiyoriy bolalarga ham) yoki xodimlarga.
// - Vasiylarga — mavjud `AnnouncementSendService` (auditoriya qoidalari, yetkazish, jurnal): sukut bo'yicha tanaffusda —
//   auditoriya sinflaridan birortasi ham darsda bo'lmagan birinchi daqiqaga rejalashtiriladi (mavjud dispetcher yuboradi),
//   «Shoshilinch» — darhol va muhim.
// - Xodimlarga — maktabning barcha faol xodimlari (yuboruvchidan tashqari): har biriga push navbati (`ANNOUNCEMENT`,
//   sukut — NEXT_BREAK, shoshilinch — NOW; qulf ekranida faqat toifa) va lentada bitta yozuv (telefon va panel).
// - «Shoshilinch» — faqat direktor (`403 URGENT_DIRECTOR_ONLY`), jurnalda alohida belgilanadi.
// - Yuborishdan oldin (`reach`): necha oila (ilovada / SMS), o'quvchi yoki xodimga yetadi va tanaffusda qachon ketadi —
//   yuborishdagi auditoriya qoidalari bilan bir xil (doiradan tashqari sinf — 403, yo'q sinf — 400).

import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma, SchoolStaffRole } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { AttendanceClock } from '../attendance/attendance-time';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { invalid } from '../common/school-errors';
import { listQuerySchema, paginate, parseOrThrow, requiredText } from '../common/school-zod';
import { AnnouncementSendService } from '../comms/announcement-send.service';
import { loadAnnouncementContext, toAnnouncementView, withStats } from '../comms/announcement-views';
import { MESSAGE_BODY_MAX, MESSAGE_TITLE_MAX } from '../comms/comms.schemas';
import { assertAnySend, assertAudienceAllowed, audienceNames, loadRoster, reachOf } from '../comms/comms-roster';
import { minutesToHhmm, tashkentMinute } from '../school-mode/school-mode-time';
import { toShiftLike } from '../school-mode/school-mode-store';
import { StaffPushQueueService } from '../staff-notify/staff-push-queue.service';
import { breakMinute } from './announcement-timing';
import { STAFF_ANNOUNCEMENT_KIND } from './leader-announcement-kind';

export const ANNOUNCEMENT_TARGETS = ['SCHOOL', 'CLASSES', 'STAFF'] as const;
type Target = (typeof ANNOUNCEMENT_TARGETS)[number];

const sendSchema = z
  .object({
    target: z.enum(ANNOUNCEMENT_TARGETS),
    classIds: z.array(z.string().min(1).max(64)).max(200).default([]),
    /** E'lon o'quvchilarning o'z ilovasida ham (faqat SCHOOL / CLASSES). */
    includeStudents: z.boolean().default(false),
    title: requiredText(MESSAGE_TITLE_MAX),
    body: requiredText(MESSAGE_BODY_MAX),
    urgent: z.boolean().default(false),
  })
  .strict();
type SendInput = z.output<typeof sendSchema>;

const listSchema = listQuerySchema.pick({ page: true, limit: true });

/** Query'dagi sinflar: `classIds=a,b` yoki takroriy `classIds=a&classIds=b`. */
const classIdList = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => (Array.isArray(v) ? v : (v ?? '').split(',')).map((id) => id.trim()).filter(Boolean))
  .pipe(z.array(z.string().max(64)).max(200));

const reachSchema = z
  .object({
    target: z.enum(ANNOUNCEMENT_TARGETS),
    classIds: classIdList,
    includeStudents: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
  })
  .strict();

/** Barcha rollar — xodim e'loni lentasida rol filtri hech kimni chiqarib tashlamasin (oluvchilar `staffIds` da). */
const ALL_ROLES = Object.values(SchoolStaffRole);

const urgentDenied = () =>
  new ForbiddenException({ code: 'URGENT_DIRECTOR_ONLY', message: 'Only the director can send an urgent announcement' });

@Injectable()
export class LeaderAnnouncementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: AnnouncementSendService,
    private readonly queue: StaffPushQueueService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
  ) {}

  async send(actor: SchoolActor, raw: unknown) {
    const data = parseOrThrow(sendSchema, raw);
    if (data.urgent && actor.role !== 'DIRECTOR') throw urgentDenied();
    return data.target === 'STAFF' ? this.toStaff(actor, data) : this.toGuardians(actor, data);
  }

  /**
   * Yuborishdan oldin: e'lon kimga yetadi va qachon ketadi (`breakAt` — tanaffus "YYYY-MM-DDTHH:mm", `null` — darhol;
   * «Shoshilinch» har doim darhol). Xodimlarga — har biriga o'z tanaffusida, shuning uchun bitta vaqt yo'q (`null`).
   */
  async reach(actor: SchoolActor, raw: Record<string, unknown>) {
    assertAnySend(actor);
    const data = parseOrThrow(reachSchema, raw);
    if (data.target === 'STAFF') {
      assertCan(actor, 'messages.sendSchool');
      const staff = await this.prisma.schoolStaff.count({ where: staffRecipientsWhere(actor) });
      return { target: data.target, staff, breakAt: null };
    }
    const classIds = data.target === 'CLASSES' ? [...new Set(data.classIds)] : [];
    if (data.target === 'CLASSES' && classIds.length === 0) throw invalid('audience.classIds');
    const audience = { kind: data.target, classIds, guardianIds: [], includeStudents: data.includeStudents };
    const roster = await loadRoster(this.prisma, actor.schoolId);
    assertAudienceAllowed(actor, 'messages.sendClass', roster, audience);
    return {
      target: data.target,
      ...reachOf(roster, audience),
      includeStudents: data.includeStudents,
      breakAt: await this.breakAt(actor.schoolId, audience, this.clock.now()),
    };
  }

  /** Rahbar ekrani: so'nggi yuborilgan / rejalashtirilgan vasiy e'lonlari va xodim e'lonlari (qoralamalarsiz). */
  async list(actor: SchoolActor, raw: Record<string, unknown>) {
    assertCan(actor, 'messages.view');
    const query = parseOrThrow(listSchema, raw);
    // Har manbadan sahifagacha bo'lgan eng yangilari (birlashtirilgan tartib to'g'ri bo'lishi uchun yetarli), jami — haqiqiy son.
    const take = query.page * query.limit;
    const schoolId = actor.schoolId;
    const [sent, scheduled, staff, sentTotal, scheduledTotal, staffTotal, ctx] = await Promise.all([
      this.prisma.schoolAnnouncement.findMany({ where: { schoolId, status: 'SENT' }, orderBy: { sentAt: 'desc' }, take }),
      this.prisma.schoolAnnouncement.findMany({ where: { schoolId, status: 'SCHEDULED' }, orderBy: { scheduledAt: 'desc' }, take }),
      this.prisma.schoolStaffNotification.findMany({ where: { schoolId, kind: STAFF_ANNOUNCEMENT_KIND }, orderBy: { at: 'desc' }, take }),
      this.prisma.schoolAnnouncement.count({ where: { schoolId, status: 'SENT' } }),
      this.prisma.schoolAnnouncement.count({ where: { schoolId, status: 'SCHEDULED' } }),
      this.prisma.schoolStaffNotification.count({ where: { schoolId, kind: STAFF_ANNOUNCEMENT_KIND } }),
      loadAnnouncementContext(this.prisma, schoolId),
    ]);
    const stored = [...sent, ...scheduled];
    const guardians = (await withStats(this.prisma, stored.map((a) => toAnnouncementView(a)))).map((v) => ({
      id: v.id,
      target: v.audience.kind as Target,
      title: v.title,
      body: v.body,
      urgent: v.priority === 'IMPORTANT',
      status: v.status,
      scheduledAt: v.scheduledAt,
      sentAt: v.sentAt,
      authorName: ctx.staffNames.get(v.byStaffId) ?? '—',
      audienceNames: audienceNames(ctx.roster, v.audience),
      includeStudents: v.audience.includeStudents,
      stats: v.stats,
      sortAt: v.sentAt ? Date.parse(v.sentAt) : Date.parse(`${v.scheduledAt}+05:00`),
    }));
    const staffRows = staff.map((n) => {
      const p = (n.params ?? {}) as Record<string, unknown>;
      return {
        id: n.id,
        target: 'STAFF' as const,
        title: String(p.title ?? ''),
        body: String(p.body ?? ''),
        urgent: p.urgent === 1,
        status: 'SENT' as const,
        scheduledAt: null,
        sentAt: n.at.toISOString(),
        authorName: ctx.staffNames.get(String(p.byStaffId ?? '')) ?? '—',
        audienceNames: [] as string[],
        includeStudents: false,
        recipients: n.staffIds.length,
        sortAt: n.at.getTime(),
      };
    });
    const merged = [...guardians, ...staffRows].sort((a, b) => b.sortAt - a.sortAt).map(({ sortAt: _sortAt, ...row }) => row);
    const start = (query.page - 1) * query.limit;
    return paginate(merged.slice(start, start + query.limit), sentTotal + scheduledTotal + staffTotal, query);
  }

  private async toGuardians(actor: SchoolActor, data: SendInput) {
    const now = this.clock.now();
    const audience = { kind: data.target, classIds: data.target === 'CLASSES' ? data.classIds : [], includeStudents: data.includeStudents };
    const scheduledAt = data.urgent ? null : await this.breakAt(actor.schoolId, audience, now);
    const view = await this.sender.send(
      actor,
      { title: data.title, body: data.body, priority: data.urgent ? 'IMPORTANT' : 'NORMAL', audience, ...(scheduledAt && { scheduledAt }) },
      undefined,
      { urgent: data.urgent, now },
    );
    const ctx = await loadAnnouncementContext(this.prisma, actor.schoolId);
    return {
      id: view.id,
      target: data.target,
      title: view.title,
      body: view.body,
      urgent: data.urgent,
      status: view.status,
      scheduledAt: view.scheduledAt,
      sentAt: view.sentAt,
      audienceNames: audienceNames(ctx.roster, view.audience),
      includeStudents: view.audience.includeStudents,
      stats: view.stats,
    };
  }

  /** Auditoriya sinflari smenalari bo'yicha keyingi tanaffus ("YYYY-MM-DDTHH:mm", Toshkent) yoki `null` — hozir. */
  private async breakAt(schoolId: string, audience: { kind: Target; classIds: string[] }, now: Date): Promise<string | null> {
    const day = tashkentDay(now);
    const [classes, holidays] = await Promise.all([
      this.prisma.schoolClass.findMany({
        where: { schoolId, ...(audience.kind === 'CLASSES' && { id: { in: audience.classIds } }) },
        select: { shift: true },
      }),
      this.prisma.schoolHoliday.findMany({ where: { schoolId, date: day }, select: { date: true } }),
    ]);
    const shifts = [...new Map(classes.map((c) => [c.shift.id, toShiftLike(c.shift)])).values()];
    const minute = breakMinute(shifts, day, tashkentMinute(now), holidays);
    return minute === null ? null : `${day}T${minutesToHhmm(minute)}`;
  }

  private async toStaff(actor: SchoolActor, data: SendInput) {
    assertCan(actor, 'messages.sendSchool');
    const now = this.clock.now();
    const recipients = await this.prisma.schoolStaff.findMany({ where: staffRecipientsWhere(actor), select: { id: true } });
    const staffIds = recipients.map((r) => r.id);
    // Bo'sh `staffIds` lentada «rol bo'yicha hammaga» degani — oluvchisiz e'lon saqlanmaydi (keyin qo'shilgan xodim ko'rmasin).
    if (staffIds.length === 0) throw invalid('target: errors.announcements.noRecipients');
    const note = await this.prisma.$transaction(async (tx) => {
      const created = await tx.schoolStaffNotification.create({
        data: {
          schoolId: actor.schoolId,
          kind: STAFF_ANNOUNCEMENT_KIND,
          at: now,
          roles: ALL_ROLES,
          classIds: [],
          staffIds,
          // Ism emas, id: ism lenta qurilganda o'qiladi (hisob o'chirilsa — allaqachon «Sobiq xodim», PII saqlanmaydi).
          params: { title: data.title, body: data.body, byStaffId: actor.staffId, urgent: data.urgent ? 1 : 0 } satisfies Prisma.InputJsonObject,
        },
      });
      for (const staffId of staffIds) {
        await this.queue.enqueue(
          {
            schoolId: actor.schoolId,
            staffId,
            kind: 'ANNOUNCEMENT',
            urgency: data.urgent ? 'NOW' : 'NEXT_BREAK',
            dedupeKey: `ANNOUNCEMENT:${created.id}`,
            data: { announcementId: created.id },
          },
          tx,
        );
      }
      await this.audit.write(
        actor,
        {
          module: 'MESSAGES',
          action: 'announcement.staff',
          summary: `${data.urgent ? 'Shoshilinch: ' : ''}"${data.title}" e'loni xodimlarga yuborildi (${staffIds.length} xodim)`,
          entityId: created.id,
          params: { title: data.title, recipients: staffIds.length, ...(data.urgent && { urgent: 1 }) },
        },
        tx,
      );
      return created;
    });
    return {
      id: note.id,
      target: 'STAFF' as const,
      title: data.title,
      body: data.body,
      urgent: data.urgent,
      status: 'SENT' as const,
      scheduledAt: null,
      sentAt: note.at.toISOString(),
      audienceNames: [] as string[],
      includeStudents: false,
      recipients: staffIds.length,
    };
  }
}

/** Xodim e'loni oluvchilari: maktabning faol xodimlari, yuboruvchidan tashqari (yuborish va `reach` uchun bir xil). */
function staffRecipientsWhere(actor: SchoolActor): Prisma.SchoolStaffWhereInput {
  return { schoolId: actor.schoolId, active: true, anonymizedAt: null, id: { not: actor.staffId } };
}
