import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { LeaderReportsService } from './leader-reports.service';

/** Rahbar telefoni — «Hisobotlar» va audit (TZ U61). Excel faylini ilova ekrandagi ma'lumotdan o'zi yasaydi. */
@ApiTags('School - Leader')
@SchoolAuth()
@Controller('school/leader')
export class LeaderReportsController {
  constructor(private readonly reports: LeaderReportsService) {}

  @Get('reports')
  @MobileAllowed('leader')
  @SchoolPermissions('reports.view')
  @ApiOperation({ summary: "Hafta / oy / chorak hisoboti, e'tibor talab sinflar, kayfiyat faqat umumiy" })
  report(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.reports.report(actor, query);
  }

  @Get('audit')
  @MobileAllowed('leader')
  @SchoolPermissions('audit.view')
  @ApiOperation({ summary: 'Audit — telefon va paneldagi har amal (kanali bilan)' })
  audit(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.reports.auditLog(actor, query);
  }
}
