// «Sababli» arizalar (TZ U35): xodim — `/api/school/attendance/absence-notices` (panel va «Parvoz Ustoz» ilovasi);
// ota-ona — `/api/parent/school/absence-notices` (Parvoz Parents).

import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../../common/decorators';
import { ConsumerJwtAuthGuard, RolesGuard } from '../../common/guards';
import { JwtPayload } from '../../common/interfaces/jwt-payload.interface';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { AbsenceNoticeParentService } from './absence-notice-parent.service';
import { AbsenceNoticesService } from './absence-notices.service';

@ApiTags('School - Absence notices')
@SchoolAuth()
@Controller('school/attendance')
export class AbsenceNoticesController {
  constructor(private readonly notices: AbsenceNoticesService) {}

  /** `?status=&classId=` — kutilayotganlar birinchi; telefonda — kutilayotganlar va so'nggi 14 kun. */
  @Get('absence-notices')
  @MobileAllowed()
  @SchoolPermissions('attendance.correct')
  list(@Actor() actor: SchoolActor, @Query() query: unknown) {
    return this.notices.list(actor, query);
  }

  /** `{ approve, rejectReason? }` — tasdiq 1 bosishda; rad etish sabab bilan. */
  @Post('absence-notices/:id/decision')
  @MobileAllowed()
  @SchoolPermissions('attendance.correct')
  @HttpCode(HttpStatus.OK)
  decide(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.notices.decide(actor, id, body);
  }

  /** «Ma'lumotnoma ko'rildi» (qog'oz ma'lumotnoma; rasm olinmaydi). */
  @Post('absence-notices/:id/certificate')
  @MobileAllowed()
  @SchoolPermissions('attendance.correct')
  @HttpCode(HttpStatus.OK)
  certificate(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.notices.markCertificate(actor, id);
  }
}

@ApiTags('School attendance (parent)')
@ApiBearerAuth('consumer-jwt')
@UseGuards(ConsumerJwtAuthGuard, RolesGuard)
@Roles('PARENT')
@Controller('parent/school')
export class AbsenceNoticeParentController {
  constructor(private readonly notices: AbsenceNoticeParentService) {}

  @Post('absence-notices')
  @ApiOperation({ summary: '«Sababli» ariza: kasallik / oilaviy / boshqa, o\'quv kunlari (3 orqaga — 7 oldinga)' })
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    return this.notices.create(user.userId, body);
  }

  @Get('absence-notices')
  @ApiOperation({ summary: 'Bog\'langan farzandlar arizalari va holat tarixi (?studentId=)' })
  list(@CurrentUser() user: JwtPayload, @Query() query: unknown) {
    return this.notices.list(user.userId, query);
  }
}
