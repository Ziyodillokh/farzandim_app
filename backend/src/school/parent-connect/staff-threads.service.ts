// Maktab paneli va «Parvoz Ustoz» → "Ota-onalar xabarlari" (TZ U15, U16): xodim FAQAT o'ziga yozilgan
// yozishmalarni ko'radi (direktor ham boshqalarnikini ko'rmaydi — psixolog va o'qituvchi suhbati maxfiy). Yagona
// istisno — «Rahbariyatga bildirish»: adresatning o'zi bitta suhbatni direktor bilan ulashadi (`escalate`, auditda;
// direktor tomoni — `leader-escalations.ts`). Ruxsat: `inbox.parents`. Javob ota-onaga push bilan boradi; auditda faqat
// metama'lumot (matn yo'q).

import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { SchoolCryptoService } from '../common/school-crypto.service';
import { conflict, notFound } from '../common/school-errors';
import { paginate, parseOrThrow } from '../common/school-zod';
import { CommsPushService } from '../comms/comms-push.service';
import { StaffPushQueueService } from '../staff-notify/staff-push-queue.service';
import { replyPush } from './parent-connect.labels';
import { staffListQuerySchema, staffReplySchema, staffStatusSchema } from './parent-connect.schemas';
import { AttendanceClock } from '../attendance/attendance-time';
import { seenVisibleFrom } from '../staff-notify/notify-policy.service';
import {
  lastMessages,
  lastParentTopics,
  messageView,
  otherAuthors,
  parentVisibleStaffRead,
  previewOf,
  studentLabel,
  threadMessages,
} from './parent-thread-views';

export const threadInclude = {
  guardian: { select: { id: true, fullName: true, relation: true, userId: true, linkStatus: true } },
  student: { select: { id: true, firstName: true, lastName: true, classId: true, class: { select: { name: true } } } },
} satisfies Prisma.SchoolParentThreadInclude;

export type ThreadRow = Prisma.SchoolParentThreadGetPayload<{ include: typeof threadInclude }>;
type StaffReply = { body: string; clientMessageId?: string | null };

@Injectable()
export class StaffThreadsService {
  private readonly logger = new Logger(StaffThreadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: SchoolCryptoService,
    private readonly audit: SchoolAuditService,
    private readonly push: CommsPushService,
    private readonly clock: AttendanceClock,
    private readonly pushQueue: StaffPushQueueService,
  ) {}

  async list(actor: SchoolActor, raw: unknown) {
    assertCan(actor, 'inbox.parents');
    const query = parseOrThrow(staffListQuerySchema, raw ?? {});
    const where: Prisma.SchoolParentThreadWhereInput = {
      ...this.ownWhere(actor),
      ...(query.status !== 'ALL' && { status: query.status }),
      ...(query.search && {
        OR: [
          { guardian: { fullName: { contains: query.search, mode: 'insensitive' } } },
          { student: { lastName: { contains: query.search, mode: 'insensitive' } } },
          { student: { firstName: { contains: query.search, mode: 'insensitive' } } },
        ],
      }),
    };
    const [total, rows, counts] = await Promise.all([
      this.prisma.schoolParentThread.count({ where }),
      this.prisma.schoolParentThread.findMany({
        where,
        include: threadInclude,
        orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.summary(actor),
    ]);
    const ids = rows.map((r) => r.id);
    const [last, topics] = await Promise.all([lastMessages(this.prisma, ids), lastParentTopics(this.prisma, ids)]);
    const items = rows.map((t) => {
      const preview = previewOf(this.crypto, last.get(t.id));
      return { ...this.view(t), preview: preview && { ...preview, topic: topics.get(t.id) ?? null } };
    });
    return { ...paginate(items, total, { page: query.page, limit: query.limit }), counts };
  }

  /** Menyu nishoni: o'qilmagan yozishmalar va ochiqlari soni. */
  async summary(actor: SchoolActor) {
    assertCan(actor, 'inbox.parents');
    const own = this.ownWhere(actor);
    const [unread, open] = await Promise.all([
      this.prisma.schoolParentThread.count({ where: { ...own, staffUnread: { gt: 0 } } }),
      this.prisma.schoolParentThread.count({ where: { ...own, status: 'OPEN' } }),
    ]);
    return { unread, open };
  }

  async get(actor: SchoolActor, id: string) {
    assertCan(actor, 'inbox.parents');
    return this.detail(await this.own(actor, id));
  }

  async reply(actor: SchoolActor, id: string, body: unknown) {
    assertCan(actor, 'inbox.parents');
    const data = parseOrThrow(staffReplySchema, body ?? {});
    await this.post(actor, await this.own(actor, id), data, 'ADDRESSEE');
    return this.detail(await this.own(actor, id));
  }

  /**
   * Xodim xabari yozishmaga. `ADDRESSEE` — adresatning o'zi (o'qilgan deb belgilanadi); `LEADER` — rahbariyatga bildirilgan
   * suhbatda direktor (TZ U55): xabar ota-onaga ham, adresatga ham yangi (adresatning o'qilmaganlari oshadi). Takroriy
   * `clientMessageId` — ikkinchi xabar yaratilmaydi.
   */
  async post(actor: SchoolActor, thread: ThreadRow, data: StaffReply, as: 'ADDRESSEE' | 'LEADER'): Promise<void> {
    if (data.clientMessageId) {
      const dup = await this.prisma.schoolParentMessage.findUnique({
        where: { threadId_clientMessageId: { threadId: thread.id, clientMessageId: data.clientMessageId } },
        select: { staffId: true },
      });
      // O'sha muallifning takrori — o'zgarishsiz; boshqa muallifning id'si bilan to'qnashuv — jim tashlanmaydi.
      if (dup?.staffId === actor.staffId) return;
      if (dup) throw conflict('clientMessageId: errors.parentThread.clientMessageIdTaken');
    }
    const now = this.clock.now();
    // Adresat javobi o'qilganini o'zi ko'rsatadi — «ko'rildi» kechiktirilmaydi (TZ U17 faqat jim o'qishga).
    const readState =
      as === 'ADDRESSEE'
        ? { staffReadAt: now, staffReadVisibleAt: null, staffReadShownAt: null, staffUnread: 0 }
        : { staffUnread: { increment: 1 } };
    await this.prisma.$transaction([
      this.prisma.schoolParentMessage.create({
        data: {
          threadId: thread.id,
          author: 'STAFF',
          staffId: actor.staffId,
          bodyEnc: this.crypto.encrypt(data.body),
          clientMessageId: data.clientMessageId ?? null,
          createdAt: now,
        },
      }),
      this.prisma.schoolParentThread.update({
        where: { id: thread.id },
        data: { lastAuthor: 'STAFF', lastMessageAt: now, parentUnread: { increment: 1 }, ...readState },
      }),
    ]);
    await this.audit.write(actor, {
      module: 'MESSAGES',
      action: as === 'ADDRESSEE' ? 'parentThread.reply' : 'parentThread.leaderReply',
      entityId: thread.id,
      summary: studentLabel(thread.student),
      params: { name: studentLabel(thread.student) },
    });
    await this.notifyParent(actor, thread, data.body);
  }

  /**
   * «Rahbariyatga bildirish» (TZ U16): adresat shu bitta suhbatni direktor bilan ulashadi — auditga yoziladi, direktorga
   * push (tanaffusda). Takror bosish — o'zgarishsiz. Direktorning o'z suhbati — 409 (u allaqachon rahbariyat).
   */
  async escalate(actor: SchoolActor, id: string) {
    assertCan(actor, 'inbox.parents');
    const thread = await this.own(actor, id);
    if (actor.role === 'DIRECTOR') throw conflict('escalate: errors.parentThread.alreadyLeadership');
    if (!thread.escalatedAt) {
      // Ulashish va audit — bitta tranzaksiyada: audit yozilmasa, suhbat ham direktorga ochilmaydi.
      const escalated = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.schoolParentThread.updateMany({
          where: { id: thread.id, escalatedAt: null },
          data: { escalatedAt: this.clock.now() },
        });
        if (updated.count !== 1) return false;
        await this.audit.write(
          actor,
          {
            module: 'MESSAGES',
            action: 'parentThread.escalate',
            entityId: thread.id,
            summary: `Rahbariyatga bildirildi: ${studentLabel(thread.student)}`,
            params: { name: studentLabel(thread.student) },
          },
          tx,
        );
        return true;
      });
      if (escalated) await this.notifyDirectors(thread);
    }
    return this.detail(await this.own(actor, id));
  }

  async markRead(actor: SchoolActor, id: string) {
    assertCan(actor, 'inbox.parents');
    const thread = await this.own(actor, id);
    const now = this.clock.now();
    // TZ U17: sokin vaqtda o'qilgan bo'lsa — ota-ona «ko'rildi»ni sokin vaqt tugagach ko'radi (shu paytgacha — oldingisi).
    const visibleAt = await seenVisibleFrom(this.prisma, actor.schoolId, actor.staffId, now);
    await this.prisma.schoolParentThread.update({
      where: { id: thread.id },
      data: {
        staffReadAt: now,
        staffUnread: 0,
        staffReadVisibleAt: visibleAt,
        staffReadShownAt: visibleAt ? parentVisibleStaffRead(thread, now) : null,
      },
    });
    return { id: thread.id, readAt: now.toISOString() };
  }

  async setStatus(actor: SchoolActor, id: string, body: unknown) {
    assertCan(actor, 'inbox.parents');
    const { status } = parseOrThrow(staffStatusSchema, body ?? {});
    const thread = await this.own(actor, id);
    if (thread.status !== status) {
      await this.prisma.schoolParentThread.update({
        where: { id: thread.id },
        data: { status, resolvedAt: status === 'RESOLVED' ? this.clock.now() : null },
      });
      await this.audit.write(actor, {
        module: 'MESSAGES',
        action: status === 'RESOLVED' ? 'parentThread.resolve' : 'parentThread.reopen',
        entityId: thread.id,
        summary: studentLabel(thread.student),
        params: { name: studentLabel(thread.student) },
      });
    }
    return this.detail(await this.own(actor, id));
  }

  // ── ichki ───────────────────────────────────────────────────────────

  private ownWhere(actor: SchoolActor): Prisma.SchoolParentThreadWhereInput {
    return { schoolId: actor.schoolId, staffId: actor.staffId };
  }

  private async own(actor: SchoolActor, id: string): Promise<ThreadRow> {
    const thread = await this.prisma.schoolParentThread.findFirst({ where: { id, ...this.ownWhere(actor) }, include: threadInclude });
    if (!thread) throw notFound(id);
    return thread;
  }

  /** Ro'yxat qatori (rahbar ro'yxati ham shuni ishlatadi). */
  view(t: ThreadRow) {
    return {
      id: t.id,
      status: t.status,
      guardian: { id: t.guardian.id, fullName: t.guardian.fullName, relation: t.guardian.relation },
      student: { id: t.student.id, name: studentLabel(t.student), className: t.student.class?.name ?? '' },
      lastAuthor: t.lastAuthor,
      lastMessageAt: t.lastMessageAt.toISOString(),
      unread: t.staffUnread,
      escalatedAt: t.escalatedAt?.toISOString() ?? null,
      createdAt: t.createdAt.toISOString(),
    };
  }

  /** Yozishma xabarlari bilan (rahbar ko'rinishi ham shuni ishlatadi): direktor yozgan xabarda — `byName`. */
  async detail(thread: ThreadRow) {
    const messages = await threadMessages(this.prisma, thread.id);
    const others = await otherAuthors(this.prisma, thread.staffId, messages);
    return {
      ...this.view(thread),
      parentReadAt: thread.parentReadAt?.toISOString() ?? null,
      messages: messages.map((m) => messageView(this.crypto, m, thread, others)),
    };
  }

  /**
   * Maktab direktor(lar)iga push navbatiga: shoshilinch emas — tanaffusda (TZ U42). Qulf ekranida faqat toifa — sinf ham
   * yo'q (qaysi sinfda shikoyat borligi ko'rinmasin). Push xatosi bildirishni buzmaydi.
   */
  private async notifyDirectors(thread: ThreadRow) {
    try {
      const directors = await this.prisma.schoolStaff.findMany({
        where: { schoolId: thread.schoolId, role: 'DIRECTOR', active: true },
        select: { id: true },
      });
      if (directors.length === 0) this.logger.warn(`rahbariyatga bildirish: maktabda faol direktor yo'q (${thread.id})`);
      for (const director of directors) {
        await this.pushQueue.enqueue({
          schoolId: thread.schoolId,
          staffId: director.id,
          kind: 'THREAD_ESCALATED',
          urgency: 'NEXT_BREAK',
          classId: null,
          dedupeKey: `THREAD_ESCALATED:${thread.id}`,
          data: { threadId: thread.id },
        });
      }
    } catch (error) {
      this.logger.warn(`rahbariyatga bildirish: direktor pushi navbatga qo'yilmadi (${thread.id}): ${String(error)}`);
    }
  }

  /** Ota-onaga push (ilovasi bo'lsa). Javob saqlangan — xato faqat log. */
  private async notifyParent(actor: SchoolActor, thread: ThreadRow, body: string) {
    const userId = thread.guardian.linkStatus === 'LINKED' ? thread.guardian.userId : null;
    if (!userId) return;
    try {
      const school = await this.push.schoolLabel(thread.schoolId);
      await this.push.sendOne(userId, (lang) => replyPush(lang, { threadId: thread.id, school, role: actor.role, body }));
    } catch (err) {
      this.logger.warn(`ota-ona javob push xatosi: ${err instanceof Error ? err.message : 'noma\'lum'}`);
    }
  }
}
