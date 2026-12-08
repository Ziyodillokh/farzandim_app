// Rahbar telefonida o'quvchi kartasi (TZ U59, U54): kartalar holati (bloklash shu yerdan — `POST /cards/:id/block`,
// qayta tasdiq bilan; `blockedReason` — bloklagan xodimning qisqa izohi) va vasiylar (bir bosishda qo'ng'iroq). Faqat
// telefonga kerakli maydonlar: chip UID, taklif kodi, o'quvchi tarixi va izohlari yo'q — ular panelda.

import { Controller, Get, Injectable, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { GuardianRelation, SchoolCardStatus } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { assertCan, assertClassInScope, SchoolActor } from '../auth/school-actor';
import { notFound } from '../common/school-errors';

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
}

@ApiTags('School - Leader (app)')
@SchoolAuth()
@Controller('school/leader/students')
export class LeaderStudentsController {
  constructor(private readonly students: LeaderStudentsService) {}

  @Get(':id')
  @MobileAllowed('leader')
  @SchoolPermissions('students.view')
  @ApiOperation({ summary: "Rahbar ilovasi: o'quvchi kartasi — kartalar va vasiylar (TZ U59)" })
  card(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.students.card(actor, id);
  }
}
