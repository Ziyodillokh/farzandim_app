// «Rahbariyatga bildirilgan» suhbatlar — direktor tomoni (TZ U16, U55): adresat ulashgan suhbatlar ro'yxati, o'qish,
// javob (ota-onaga ham, adresat ustozga ham ko'rinadi — `byName`) va «hal qilindi» (✓). Faqat direktor: suhbatni
// adresat direktor bilan ulashadi; admin va boshqa xodim ulashilmagan suhbatni ham, ulashilganini ham ko'rmaydi.
// Panelda ham, «Parvoz Ustoz» rahbar rejimida ham (`leader`) bir xil yo'llar.

import { Body, Controller, Get, HttpCode, HttpStatus, Injectable, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { AttendanceClock } from '../attendance/attendance-time';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { SchoolCryptoService } from '../common/school-crypto.service';
import { pageOf } from '../comms/comms-paging';
import { matchesSearch, normalizeSearch } from '../common/list-query';
import { forbidden, notFound } from '../common/school-errors';
import { msg, paginate, parseOrThrow } from '../common/school-zod';
import { staffListQuerySchema, staffReplySchema } from './parent-connect.schemas';
import { lastMessages, previewOf, studentLabel } from './parent-thread-views';
import { StaffThreadsService, threadInclude, ThreadRow } from './staff-threads.service';

const escalatedInclude = { ...threadInclude, staff: { select: { id: true, fullName: true } } } satisfies Prisma.SchoolParentThreadInclude;
type EscalatedRow = Prisma.SchoolParentThreadGetPayload<{ include: typeof escalatedInclude }>;

/** Qidiruv (D06 lupa) — normallashtirilgandan keyin kamida shuncha belgi; bo'sh — qidiruvsiz ro'yxat. */
const MIN_SEARCH = 2;

const escalationListSchema = staffListQuerySchema
  .transform((query) => ({ ...query, search: normalizeSearch(query.search ?? '') }))
  .refine((query) => query.search.length === 0 || query.search.length >= MIN_SEARCH, { path: ['search'], message: msg.tooShort });

type EscalationListQuery = z.output<typeof escalationListSchema>;

const ORDER = [{ lastMessageAt: 'desc' }, { id: 'desc' }] satisfies Prisma.SchoolParentThreadOrderByWithRelationInput[];

/** Qidiriladigan maydonlar: o'quvchi ismi, sinfi, adresat ustoz va ota-ona ismi (har biri alohida). */
const searchSelect = {
  id: true,
  guardian: { select: { fullName: true } },
  staff: { select: { fullName: true } },
  student: { select: { firstName: true, lastName: true, class: { select: { name: true } } } },
} satisfies Prisma.SchoolParentThreadSelect;
type SearchRow = Prisma.SchoolParentThreadGetPayload<{ select: typeof searchSelect }>;

const searchFields = (t: SearchRow) => [`${t.student.lastName} ${t.student.firstName}`, t.student.class?.name ?? '', t.staff.fullName, t.guardian.fullName];

@Injectable()
export class LeaderEscalationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: SchoolCryptoService,
    private readonly audit: SchoolAuditService,
    private readonly clock: AttendanceClock,
    private readonly threads: StaffThreadsService,
  ) {}

  /** `search` (D06 lupa) — o'quvchi ismi, sinfi, ustoz yoki ota-ona ismi bo'yicha; `counts.open` qidiruvdan qat'i nazar. */
  async list(actor: SchoolActor, raw: unknown) {
    assertDirector(actor);
    const query = parseOrThrow(escalationListSchema, raw ?? {});
    const escalated = { schoolId: actor.schoolId, escalatedAt: { not: null } } satisfies Prisma.SchoolParentThreadWhereInput;
    const where = { ...escalated, ...(query.status !== 'ALL' && { status: query.status }) };
    const [{ rows, total, page }, open] = await Promise.all([
      query.search ? this.searchPage(where, query) : this.page(where, query),
      this.prisma.schoolParentThread.count({ where: { ...escalated, status: 'OPEN' } }),
    ]);
    const last = await lastMessages(this.prisma, rows.map((r) => r.id));
    const items = rows.map((t) => ({ ...this.view(t), preview: previewOf(this.crypto, last.get(t.id)) }));
    return { ...paginate(items, total, { page, limit: query.limit }), counts: { open } };
  }

  private async page(where: Prisma.SchoolParentThreadWhereInput, query: EscalationListQuery) {
    const [total, rows] = await Promise.all([
      this.prisma.schoolParentThread.count({ where }),
      this.prisma.schoolParentThread.findMany({
        where,
        include: escalatedInclude,
        orderBy: ORDER,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);
    return { rows, total, page: query.page };
  }

  /**
   * Qidiruv xotirada (bildirilgan suhbatlar maktabda oz; o'zbek apostroflari `normalizeSearch` bilan bir xil): avval
   * faqat qidiriladigan maydonlar, keyin sahifadagi suhbatlar to'liq — tartib saqlanadi.
   */
  private async searchPage(where: Prisma.SchoolParentThreadWhereInput, query: EscalationListQuery) {
    const candidates = await this.prisma.schoolParentThread.findMany({ where, select: searchSelect, orderBy: ORDER });
    const matched = candidates.filter((t) => searchFields(t).some((field) => matchesSearch(field, query.search)));
    const { items, pagination } = pageOf(matched, query.page, query.limit);
    const full = await this.prisma.schoolParentThread.findMany({ where: { id: { in: items.map((t) => t.id) } }, include: escalatedInclude });
    const byId = new Map(full.map((t) => [t.id, t]));
    return { rows: items.flatMap((t) => byId.get(t.id) ?? []), total: pagination.total, page: pagination.page };
  }

  async get(actor: SchoolActor, id: string) {
    assertDirector(actor);
    return this.detail(await this.escalated(actor, id));
  }

  /** Direktor javobi — suhbatning o'zida: ota-onaga push, adresat ustozda o'qilmagan bo'lib ko'rinadi. */
  async reply(actor: SchoolActor, id: string, body: unknown) {
    assertDirector(actor);
    const data = parseOrThrow(staffReplySchema, body ?? {});
    await this.threads.post(actor, await this.escalated(actor, id), data, 'LEADER');
    return this.detail(await this.escalated(actor, id));
  }

  /** «Hal qilindi» (✓) — adresat ham ko'radi va kerak bo'lsa qayta ochadi. */
  async resolve(actor: SchoolActor, id: string) {
    assertDirector(actor);
    const thread = await this.escalated(actor, id);
    if (thread.status !== 'RESOLVED') {
      await this.prisma.schoolParentThread.update({ where: { id: thread.id }, data: { status: 'RESOLVED', resolvedAt: this.clock.now() } });
      await this.audit.write(actor, {
        module: 'MESSAGES',
        action: 'parentThread.leaderResolve',
        entityId: thread.id,
        summary: studentLabel(thread.student),
        params: { name: studentLabel(thread.student) },
      });
    }
    return this.detail(await this.escalated(actor, id));
  }

  private async escalated(actor: SchoolActor, id: string): Promise<EscalatedRow> {
    const thread = await this.prisma.schoolParentThread.findFirst({
      where: { id, schoolId: actor.schoolId, escalatedAt: { not: null } },
      include: escalatedInclude,
    });
    if (!thread) throw notFound(id);
    return thread;
  }

  private view(t: EscalatedRow) {
    // Direktorga adresatning o'qilmaganlari emas — adresat (ustoz) kimligi ko'rsatiladi.
    const { unread: _unread, ...rest } = this.threads.view(t as ThreadRow);
    return { ...rest, teacher: { id: t.staff.id, fullName: t.staff.fullName } };
  }

  private async detail(t: EscalatedRow) {
    const { unread: _unread, ...rest } = await this.threads.detail(t as ThreadRow);
    return { ...rest, teacher: { id: t.staff.id, fullName: t.staff.fullName } };
  }
}

/** Suhbat direktor bilan ulashiladi (TZ U16) — admin ham ko'rmaydi. */
function assertDirector(actor: SchoolActor): void {
  assertCan(actor, 'inbox.parents');
  if (actor.role !== 'DIRECTOR') throw forbidden('escalations: director only');
}

@ApiTags('School - Parent threads')
@SchoolAuth()
@Controller('school/leader/escalations')
export class LeaderEscalationsController {
  constructor(private readonly escalations: LeaderEscalationsService) {}

  @Get()
  @MobileAllowed('leader')
  @SchoolPermissions('inbox.parents')
  @ApiOperation({ summary: "Rahbariyatga bildirilgan suhbatlar (TZ U55) — faqat direktor; ?search — o'quvchi, sinf, ustoz yoki ota-ona ismi (≥ 2 belgi)" })
  list(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.escalations.list(actor, query);
  }

  @Get(':id')
  @MobileAllowed('leader')
  @SchoolPermissions('inbox.parents')
  get(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.escalations.get(actor, id);
  }

  @Post(':id/messages')
  @MobileAllowed('leader')
  @SchoolPermissions('inbox.parents')
  @ApiOperation({ summary: "Direktor javobi — ota-onaga va adresat ustozga ko'rinadi" })
  reply(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.escalations.reply(actor, id, body);
  }

  @Post(':id/resolve')
  @MobileAllowed('leader')
  @SchoolPermissions('inbox.parents')
  @HttpCode(HttpStatus.OK)
  resolve(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.escalations.resolve(actor, id);
  }
}
