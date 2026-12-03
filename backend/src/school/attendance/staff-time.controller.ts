import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { StaffCardsService } from './staff-cards.service';
import { StaffDaysService } from './staff-days.service';

/** Xodimlar davomati (panel «Xodimlar davomati»): kartalar, kunlik holat, oylik tabel, tuzatish, o'z tarixi. */
@ApiTags('School - Staff time')
@SchoolAuth()
@Controller('school/staff-time')
export class StaffTimeController {
  constructor(
    private readonly cards: StaffCardsService,
    private readonly days: StaffDaysService,
  ) {}

  @Get('cards')
  listCards(@Actor() actor: SchoolActor) {
    return this.cards.list(actor);
  }

  @Post('cards')
  assignCard(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.cards.assign(actor, body);
  }

  @Post('cards/:id/block')
  @HttpCode(HttpStatus.OK)
  blockCard(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.cards.block(actor, id, body);
  }

  @Post('cards/:id/unblock')
  @HttpCode(HttpStatus.OK)
  unblockCard(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.cards.unblock(actor, id);
  }

  @Delete('cards/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeCard(@Actor() actor: SchoolActor, @Param('id') id: string) {
    await this.cards.remove(actor, id);
  }

  @Get('day')
  day(@Actor() actor: SchoolActor, @Query() query: unknown) {
    return this.days.day(actor, query);
  }

  @Get('month')
  month(@Actor() actor: SchoolActor, @Query() query: unknown) {
    return this.days.month(actor, query);
  }

  /** Xodimning o'z oyi — har bir xodim faqat o'zinikini ko'radi. */
  @Get('me')
  mine(@Actor() actor: SchoolActor, @Query() query: unknown) {
    return this.days.mine(actor, query);
  }

  @Put('days/:staffId/:date')
  correct(@Actor() actor: SchoolActor, @Param('staffId') staffId: string, @Param('date') date: string, @Body() body: unknown) {
    return this.days.correct(actor, staffId, date, body);
  }
}
