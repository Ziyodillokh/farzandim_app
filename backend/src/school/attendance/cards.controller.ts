import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { SCHOOL_KIOSK_LIMIT } from '../../common/throttle/throttle.config';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions, StepUp } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { CardReservationsService } from './card-reservations.service';
import { CardsService, toMobileCardView } from './cards.service';

/** NFC kartalar (panel «Kartalar»): ro'yxat, biriktirish, bloklash, tegishlar jurnali. */
@ApiTags('School - Cards')
@SchoolAuth()
@Controller('school/cards')
export class CardsController {
  constructor(
    private readonly cards: CardsService,
    private readonly reservations: CardReservationsService,
  ) {}

  @Get()
  list(@Actor() actor: SchoolActor, @Query() query: unknown) {
    return this.cards.list(actor, query);
  }

  @Get('taps')
  taps(@Actor() actor: SchoolActor, @Query() query: unknown) {
    return this.cards.taps(actor, query);
  }

  /** Karta partiyasi: raqam ajratilgan, chip hali bog'lanmagan o'quvchilar (bosmaxona ro'yxati). */
  @Get('reservations')
  listReservations(@Actor() actor: SchoolActor) {
    return this.reservations.list(actor);
  }

  @Post('reservations')
  @HttpCode(HttpStatus.OK)
  reserve(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.reservations.reserve(actor, body);
  }

  /** Chop etilgan raqamlarni tiklash (o'quvchi ↔ kartaga bosilgan raqam), hammasi yoki hech narsa. */
  @Post('reservations/restore')
  @HttpCode(HttpStatus.OK)
  restoreReservations(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.reservations.restore(actor, body);
  }

  @Delete('reservations/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancelReservation(@Actor() actor: SchoolActor, @Param('id') id: string) {
    await this.reservations.cancel(actor, id);
  }

  @Post('reservations/:id/bind')
  // Ketma-ket stansiya: kartalar tez-tez tegiziladi — kiosk limiti (umumiy yozish limitiga kirmaydi).
  @Throttle({ schoolKiosk: SCHOOL_KIOSK_LIMIT })
  bindReservation(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.reservations.bind(actor, id, body);
  }

  /** Ta'minotchi fayli: kartaga bosilgan raqam ↔ chip UID, bir yo'la. */
  @Post('import')
  @HttpCode(HttpStatus.OK)
  importBindings(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.reservations.importBindings(actor, body);
  }

  @Post()
  assign(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.cards.assign(actor, body);
  }

  /** Ilovada — rahbar, o'quvchi kartasidan, qayta tasdiq bilan (TZ U59, U62). */
  @Post(':id/block')
  @MobileAllowed('leader')
  @StepUp()
  @SchoolPermissions('students.manage', 'attendance.mark')
  @HttpCode(HttpStatus.OK)
  async block(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    const view = await this.cards.block(actor, id, body);
    return actor.channel === 'MOBILE' ? toMobileCardView(view) : view;
  }

  @Post(':id/unblock')
  @HttpCode(HttpStatus.OK)
  unblock(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.cards.unblock(actor, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Actor() actor: SchoolActor, @Param('id') id: string) {
    await this.cards.remove(actor, id);
  }
}
