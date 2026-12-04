// Panel: xodimni «Parvoz Ustoz» ilovasidan chiqarish (TZ U06). Ilovaga ulash kodi (U01) — P12.

import { Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { StaffSessionsService } from './staff-sessions.service';

@ApiTags('School - Staff')
@SchoolAuth()
@Controller('school/staff')
export class StaffAppAccessController {
  constructor(private readonly sessions: StaffSessionsService) {}

  @Post(':id/mobile-revoke')
  @SchoolPermissions('staff.appAccess')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '«Ilovadan chiqarish»: xodimning barcha ilova sessiyalari yopiladi' })
  revokeMobile(@Actor() actor: SchoolActor, @Param('id', ParseUUIDPipe) id: string) {
    return this.sessions.revokeMobile(actor, id);
  }
}
