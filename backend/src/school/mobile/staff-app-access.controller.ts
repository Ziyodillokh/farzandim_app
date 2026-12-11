// Panel va rahbar telefoni (TZ U58): xodimni «Parvoz Ustoz» ilovasiga ulash (bir martalik kod — TZ U01) va ilovadan
// chiqarish (TZ U06; telefon tozalanadi). Admin direktorni chiqara olmaydi; direktorga kodni faqat direktorning o'zi oladi
// — admin ham, boshqa direktor ham emas (403 DIRECTOR_CODE_SELF_ONLY, servisda).

import { Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions, StepUp } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { ActivationService } from './activation.service';
import { StaffSessionsService } from './staff-sessions.service';

@ApiTags('School - Staff')
@SchoolAuth()
@Controller('school/staff')
export class StaffAppAccessController {
  constructor(
    private readonly sessions: StaffSessionsService,
    private readonly activation: ActivationService,
  ) {}

  @Post(':id/app-code')
  @MobileAllowed('leader')
  // Kod — xodim nomidan ilovaga kirish kaliti: telefonda qayta tasdiq imzosi bilan (TZ U62); panel o'zgarmaydi.
  @StepUp()
  @SchoolPermissions('staff.appAccess')
  @ApiOperation({ summary: '«Ilovaga ulash»: bir martalik kod (QR + 10 belgi). Kod faqat shu javobda ko\'rinadi' })
  issueCode(@Actor() actor: SchoolActor, @Param('id', ParseUUIDPipe) id: string) {
    return this.activation.issue(actor, id);
  }

  @Post(':id/mobile-revoke')
  @MobileAllowed('leader')
  @StepUp()
  @SchoolPermissions('staff.appAccess')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '«Ilovadan chiqarish»: xodimning barcha ilova sessiyalari yopiladi' })
  revokeMobile(@Actor() actor: SchoolActor, @Param('id', ParseUUIDPipe) id: string) {
    return this.sessions.revokeMobile(actor, id);
  }
}
