import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { LeaderRemindersService } from './leader-reminders.service';

/** Rahbar telefoni — «Eslatmalar · N faol» (TZ U57): faqat ko'rish; yaratish va tahrirlash — Maktab panelida. */
@ApiTags('School - Leader')
@SchoolAuth()
@Controller('school/leader')
export class LeaderRemindersController {
  constructor(private readonly reminders: LeaderRemindersService) {}

  @Get('reminders')
  @MobileAllowed('leader')
  @SchoolPermissions('reminders.manage')
  @ApiOperation({ summary: "Faol eslatmalar (yoqilgan va kelgusi), eng yaqini birinchi — faqat ko'rish" })
  list(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.reminders.list(actor, query);
  }
}
