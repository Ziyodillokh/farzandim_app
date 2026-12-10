import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { LeaderAttendanceService } from './leader-attendance.service';
import { LeaderHomeService } from './leader-home.service';

/**
 * «Parvoz Ustoz» rahbar rejimi (TZ U53, U54): «Maktab» bosh sahifasi va davomat. Faqat rahbar sessiyasiga
 * (`@MobileAllowed('leader')`, 2FA bilan ochilgan direktor / admin) — `mobile-routes.ts` va `LEADER_PROBES` da.
 */
@ApiTags('School - Leader (mobile)')
@SchoolAuth()
@Controller('school/leader')
export class LeaderHomeController {
  constructor(
    private readonly home: LeaderHomeService,
    private readonly attendance: LeaderAttendanceService,
  ) {}

  @Get('home')
  @MobileAllowed('leader')
  @SchoolPermissions('dashboard.view')
  @ApiOperation({ summary: '«Maktab»: bugungi davomat yig\'masi va «Diqqat» (eng muhim 3 ta ish, matnsiz)' })
  getHome(@Actor() actor: SchoolActor) {
    return this.home.home(actor);
  }

  @Get('attendance')
  @MobileAllowed('leader')
  @SchoolPermissions('attendance.view')
  @ApiOperation({ summary: 'Bugungi sinflar: kechikkan yo\'qlama tepada, keyin eng past foiz' })
  classes(@Actor() actor: SchoolActor) {
    return this.attendance.classes(actor);
  }

  @Get('attendance/students')
  @MobileAllowed('leader')
  @SchoolPermissions('attendance.view')
  @ApiOperation({ summary: "Bugun kechikkan yoki kelmagan o'quvchilar butun maktab bo'yicha (?status=LATE|ABSENT&page&limit)" })
  students(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.attendance.students(actor, query);
  }

  @Get('attendance/classes/:id')
  @MobileAllowed('leader')
  @SchoolPermissions('attendance.view')
  @ApiOperation({ summary: 'Sinf ichida kim yo\'q, nima uchun va vasiy telefoni' })
  classDetail(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.attendance.classDetail(actor, id);
  }
}
