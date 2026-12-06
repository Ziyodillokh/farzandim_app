import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { MeTodayService } from './me-today.service';

/** Xodimning o'zi haqida (panel va «Parvoz Ustoz» ilovasi): faqat o'z ma'lumoti — `MOBILE_ROUTES` da `self`. */
@ApiTags('School - Me')
@SchoolAuth()
@Controller('school/me')
export class MeController {
  constructor(private readonly today: MeTodayService) {}

  @Get('today')
  @MobileAllowed()
  @ApiOperation({ summary: "«Bugun» (TZ U10): o'z darslari, qo'ng'iroq bosqichi, navbat va ma'lumot xatolari" })
  getToday(@Actor() actor: SchoolActor) {
    return this.today.today(actor);
  }

  @Post('data-issue')
  @HttpCode(200)
  @MobileAllowed()
  @ApiOperation({ summary: "«Administratsiyaga xabar» (TZ U11): jadval / dars yuklamasi xatosi — direktor va admin lentasiga" })
  reportIssue(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.today.reportIssue(actor, body);
  }
}
