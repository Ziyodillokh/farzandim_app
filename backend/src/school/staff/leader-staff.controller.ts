import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions, StepUp } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { LeaderStaffService } from './leader-staff.service';

/**
 * «Parvoz Ustoz» rahbar rejimi — «Xodimlar» (TZ U58). Faqat rahbar sessiyasiga (`@MobileAllowed('leader')`); ilovadan
 * chiqarish va ulanish kodi — mavjud `POST /school/staff/:id/mobile-revoke` va `/app-code` (rahbarga ham ochiq). Yangi xodim,
 * to'xtatish, qayta faollashtirish va chiqarish — telefonda qayta tasdiq bilan (`@StepUp()`, TZ U62).
 */
@ApiTags('School - Leader (mobile)')
@SchoolAuth()
@Controller('school/leader/staff')
export class LeaderStaffController {
  constructor(private readonly staff: LeaderStaffService) {}

  @Get()
  @MobileAllowed('leader')
  @SchoolPermissions('staff.view')
  @ApiOperation({ summary: 'Xodimlar: kim ilovada, kim ulanmagan' })
  list(@Actor() actor: SchoolActor) {
    return this.staff.list(actor);
  }

  @Get(':id')
  @MobileAllowed('leader')
  @SchoolPermissions('staff.view')
  @ApiOperation({ summary: 'Xodim varag\'i: vakolatlar va to\'xtatish sababi (faollik sonlarisiz — «Ustoz kafolati»)' })
  card(@Actor() actor: SchoolActor, @Param('id', ParseUUIDPipe) id: string) {
    return this.staff.card(actor, id);
  }

  @Post()
  @MobileAllowed('leader')
  @StepUp()
  @SchoolPermissions('staff.manage')
  @ApiOperation({ summary: 'Yangi o\'qituvchi / sinf rahbari + QR ulanish kodi (faqat direktor)' })
  create(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.staff.create(actor, body);
  }

  @Post(':id/suspend')
  @MobileAllowed('leader')
  @StepUp()
  @SchoolPermissions('staff.manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '«Vaqtincha to\'xtatish» sabab bilan (faqat direktor)' })
  suspend(@Actor() actor: SchoolActor, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.staff.suspend(actor, id, body);
  }

  @Post(':id/resume')
  @MobileAllowed('leader')
  @StepUp()
  @SchoolPermissions('staff.manage')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Qayta faollashtirish (faqat direktor)' })
  resume(@Actor() actor: SchoolActor, @Param('id', ParseUUIDPipe) id: string) {
    return this.staff.resume(actor, id);
  }
}
