import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions, StepUp } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { LeaderAnnouncementsService } from './leader-announcements.service';

/**
 * Rahbar telefoni — e'lonlar (TZ U56). Yuborish: butun maktab / sinflar / xodimlar; «Shoshilinch» — faqat direktor;
 * telefonda qayta tasdiq (barmoq izi / PIN imzosi, TZ U62).
 */
@ApiTags('School - Leader')
@SchoolAuth()
@Controller('school/leader/announcements')
export class LeaderAnnouncementsController {
  constructor(private readonly announcements: LeaderAnnouncementsService) {}

  @Get()
  @MobileAllowed('leader')
  @SchoolPermissions('messages.view')
  @ApiOperation({ summary: "So'nggi e'lonlar (vasiylarga va xodimlarga), statistika bilan; qoralamalarsiz" })
  list(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.announcements.list(actor, query);
  }

  @Post()
  @MobileAllowed('leader')
  @StepUp()
  @SchoolPermissions('messages.sendSchool', 'messages.sendClass')
  @ApiOperation({ summary: "E'lon yuborish: sukut — tanaffusda, «Shoshilinch» — darhol (faqat direktor)" })
  send(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.announcements.send(actor, body);
  }
}
