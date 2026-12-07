import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { DashboardService } from './dashboard.service';
import { NotificationsService } from './notifications.service';
import { ReportsService } from './reports.service';
import { SearchService } from './search.service';

/** Bosh sahifa, bildirishnomalar markazi, oylik hisobot va global qidiruv. */
@ApiTags('School - Insights')
@SchoolAuth()
@Controller('school')
export class InsightsController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly notifications: NotificationsService,
    private readonly reports: ReportsService,
    private readonly search: SearchService,
  ) {}

  @Get('dashboard/overview')
  @ApiOperation({ summary: 'Rolga mos bosh sahifa (ruxsatsiz bo\'lim — null)' })
  overview(@Actor() actor: SchoolActor) {
    return this.dashboard.overview(actor);
  }

  @Get('notifications/feed')
  @MobileAllowed()
  @ApiOperation({ summary: "Bildirishnomalar lentasi (`read` bilan, TZ U44); `?since` — faqat yangilari" })
  feed(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.notifications.feed(actor, query);
  }

  @Post('notifications/read')
  @HttpCode(200)
  @MobileAllowed()
  @ApiOperation({ summary: "Bildirishnomalar o'qildi (`items: [{ id, at }]`) — panel va ilova uchun umumiy" })
  markRead(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.notifications.markRead(actor, body);
  }

  @Post('notifications/read-all')
  @HttpCode(200)
  @MobileAllowed()
  @ApiOperation({ summary: "Hammasini o'qildi (shu paytgacha bo'lganlar)" })
  markAllRead(@Actor() actor: SchoolActor) {
    return this.notifications.markAllRead(actor);
  }

  @Get('reports/monthly')
  monthly(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.reports.monthly(actor, query);
  }

  @Get('search')
  query(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.search.query(actor, query);
  }
}
