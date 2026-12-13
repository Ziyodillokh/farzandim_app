import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { MeTeachingService } from './me-teaching.service';
import { MeTodayService } from './me-today.service';
import { MeWeekService } from './me-week.service';

/** Xodimning o'zi haqida (panel va «Parvoz Ustoz» ilovasi): faqat o'z ma'lumoti — `MOBILE_ROUTES` da `self`. */
@ApiTags('School - Me')
@SchoolAuth()
@Controller('school/me')
export class MeController {
  constructor(
    private readonly today: MeTodayService,
    private readonly teachingSvc: MeTeachingService,
    private readonly weekSvc: MeWeekService,
  ) {}

  @Get('today')
  @MobileAllowed()
  @ApiOperation({ summary: "«Bugun» (TZ U10): o'z darslari, qo'ng'iroq bosqichi, navbat va ma'lumot xatolari" })
  getToday(@Actor() actor: SchoolActor) {
    return this.today.today(actor);
  }

  @Get('week')
  @MobileAllowed()
  @ApiOperation({
    summary: "«Hafta»: tanlangan Toshkent haftasi (?date=YYYY-MM-DD — haftaning istalgan kuni, bo'sh — bugun) — har kuni o'z darslari, o'rinbosarlik va bayram bilan",
  })
  getWeek(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.weekSvc.week(actor, query);
  }

  @Get('teaching')
  @MobileAllowed()
  @ApiOperation({ summary: "Uy ishi formasi uchun (TZ U20): faol dars yuklamasi va rahbarlik sinflari, fanlari bilan" })
  getTeaching(@Actor() actor: SchoolActor) {
    return this.teachingSvc.teaching(actor);
  }

  @Post('data-issue')
  @HttpCode(200)
  @MobileAllowed()
  @ApiOperation({ summary: "«Administratsiyaga xabar» (TZ U11): jadval / dars yuklamasi xatosi — direktor va admin lentasiga" })
  reportIssue(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.today.reportIssue(actor, body);
  }
}
