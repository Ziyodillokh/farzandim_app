import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { SCHOOL_KIOSK_LIMIT } from '../../common/throttle/throttle.config';
import { Actor, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { StaffCardReservationsService } from './staff-card-reservations.service';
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
    private readonly reservations: StaffCardReservationsService,
  ) {}

  /** Xodim kartasi partiyasi: bosmaxona navbati (raqam ajratilgan, chip bog'lanmagan). */
  @Get('reservations')
  listReservations(@Actor() actor: SchoolActor) {
    return this.reservations.list(actor);
  }

  @Post('reservations')
  @HttpCode(HttpStatus.OK)
  reserve(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.reservations.reserve(actor, body);
  }

  /** Chop etilgan raqamlarni tiklash (xodim ↔ kartaga bosilgan raqam), hammasi yoki hech narsa. */
  @Post('reservations/restore')
  @HttpCode(HttpStatus.OK)
  restoreReservations(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.reservations.restore(actor, body);
  }

  /** Bosmaxona uchun rasmlar (data URL, karta raqami bilan). */
  @Get('reservations/photos')
  reservationPhotos(@Actor() actor: SchoolActor) {
    return this.reservations.photos(actor);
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

  @Get('cards')
  listCards(@Actor() actor: SchoolActor) {
    return this.cards.list(actor);
  }

  /** Kioskda yaqinda tegizilgan tanilmagan kartalar — xodimga biriktirishda tanlash uchun. */
  @Get('cards/unknown-taps')
  recentUnknownCards(@Actor() actor: SchoolActor) {
    return this.cards.recentUnknown(actor);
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
