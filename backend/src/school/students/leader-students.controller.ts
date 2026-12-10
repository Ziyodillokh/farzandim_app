// Rahbar telefonida o'quvchi kartasi (TZ U59, U54): kartalar holati (bloklash shu yerdan — `POST /cards/:id/block`,
// qayta tasdiq bilan; `blockedReason` — bloklagan xodimning qisqa izohi) va vasiylar (bir bosishda qo'ng'iroq). Faqat
// telefonga kerakli maydonlar: chip UID, taklif kodi, o'quvchi tarixi va izohlari yo'q — ular panelda.
//
// Ro'yxat (`GET /school/leader/students`): sinf o'quvchilari yoki ism bo'yicha qidiruv — kartasi yo'qolgan o'quvchiga
// telefondan yetib borish uchun (sinf sahifasida faqat bugun yo'qlar bor). Butun maktabni sahifalab berish yo'q: sinf
// yoki kamida 2 harfli qidiruv shart. Javobda faqat ism, sinf va faol karta bor-yo'qligi.

import { Controller, Get, Injectable, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { GuardianRelation, SchoolCardStatus } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { assertCan, assertClassInScope, classScopeWhere, SchoolActor } from '../auth/school-actor';
import { pageOf } from '../comms/comms-paging';
import { compareUz, matchesSearch, normalizeSearch } from '../common/list-query';
import { notFound } from '../common/school-errors';
import { msg, parseOrThrow } from '../common/school-zod';

/** Qidiruv kamida shuncha belgi (sinfsiz) — butun maktab ro'yxati telefonga chiqmasin. */
const MIN_SEARCH = 2;
const MAX_PAGE_SIZE = 50;

const studentListSchema = z
  .object({
    classId: z.string().trim().min(1).max(64).optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(30),
  })
  .strict()
  .refine((q) => q.classId !== undefined || normalizeSearch(q.search ?? '').length >= MIN_SEARCH, {
    path: ['search'],
    message: msg.tooShort,
  });

export interface LeaderStudentListItem {
  id: string;
  fullName: string;
  classId: string | null;
  className: string | null;
  hasActiveCard: boolean;
}

export interface LeaderStudentView {
  id: string;
  fullName: string;
  classId: string | null;
  className: string | null;
  /** Avval faollari, keyin eng yangisi. */
  cards: Array<{ id: string; number: string; status: SchoolCardStatus; blockedAt: Date | null; blockedReason: string | null }>;
  guardians: Array<{ id: string; fullName: string; relation: GuardianRelation; phone: string }>;
}

@Injectable()
export class LeaderStudentsService {
  constructor(private readonly prisma: PrismaService) {}

  async card(actor: SchoolActor, id: string): Promise<LeaderStudentView> {
    assertCan(actor, 'students.view');
    const student = await this.prisma.schoolStudent.findFirst({
      where: { id, schoolId: actor.schoolId, archived: false },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        classId: true,
        class: { select: { name: true } },
        cards: {
          select: { id: true, number: true, status: true, blockedAt: true, blockedReason: true },
          orderBy: { issuedAt: 'desc' },
        },
        guardians: { select: { guardian: { select: { id: true, fullName: true, relation: true, phone: true } } } },
      },
    });
    if (!student) throw notFound(id);
    assertClassInScope(actor, 'students.view', student.classId);
    const active = (status: SchoolCardStatus) => (status === 'ACTIVE' ? 0 : 1);
    return {
      id: student.id,
      fullName: `${student.lastName} ${student.firstName}`,
      classId: student.classId,
      className: student.class?.name ?? null,
      cards: [...student.cards].sort((a, b) => active(a.status) - active(b.status)),
      guardians: student.guardians.map((g) => g.guardian).sort((a, b) => a.fullName.localeCompare(b.fullName)),
    };
  }

  /** Sinf o'quvchilari (ism tartibida) yoki ism bo'yicha qidiruv (sinf, keyin ism tartibida). */
  async list(actor: SchoolActor, raw: Record<string, unknown>) {
    assertCan(actor, 'students.view');
    const query = parseOrThrow(studentListSchema, raw);
    if (query.classId) await this.assertClass(actor, query.classId);
    const rows = await this.prisma.schoolStudent.findMany({
      where: {
        schoolId: actor.schoolId,
        archived: false,
        ...(query.classId ? { classId: query.classId } : classScopeWhere(actor, 'students.view')),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        classId: true,
        class: { select: { name: true } },
        cards: { where: { status: 'ACTIVE' }, select: { id: true }, take: 1 },
      },
    });
    const items: LeaderStudentListItem[] = rows
      .map((s) => ({
        id: s.id,
        fullName: `${s.lastName} ${s.firstName}`,
        classId: s.classId,
        className: s.class?.name ?? null,
        hasActiveCard: s.cards.length > 0,
      }))
      .filter((s) => matchesSearch(s.fullName, query.search ?? ''))
      .sort((a, b) => compareUz(a.className ?? '', b.className ?? '') || compareUz(a.fullName, b.fullName));
    return pageOf(items, query.page, query.limit);
  }

  /** Boshqa maktab yoki yo'q sinf — 404; doiradan tashqari — 403. */
  private async assertClass(actor: SchoolActor, classId: string) {
    const found = await this.prisma.schoolClass.findFirst({ where: { id: classId, schoolId: actor.schoolId }, select: { id: true } });
    if (!found) throw notFound(classId);
    assertClassInScope(actor, 'students.view', classId);
  }
}

@ApiTags('School - Leader (app)')
@SchoolAuth()
@Controller('school/leader/students')
export class LeaderStudentsController {
  constructor(private readonly students: LeaderStudentsService) {}

  @Get()
  @MobileAllowed('leader')
  @SchoolPermissions('students.view')
  @ApiOperation({ summary: "Rahbar ilovasi: sinf o'quvchilari yoki ism bo'yicha qidiruv (kartaga yetish uchun)" })
  list(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.students.list(actor, query);
  }

  @Get(':id')
  @MobileAllowed('leader')
  @SchoolPermissions('students.view')
  @ApiOperation({ summary: "Rahbar ilovasi: o'quvchi kartasi — kartalar va vasiylar (TZ U59)" })
  card(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.students.card(actor, id);
  }
}
