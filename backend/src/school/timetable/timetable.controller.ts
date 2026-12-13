import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../../common/decorators';
import { ConsumerJwtAuthGuard, RolesGuard } from '../../common/guards';
import { JwtPayload } from '../../common/interfaces/jwt-payload.interface';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { SubstitutionsService } from './substitutions.service';
import { TimetableChildService } from './timetable-child.service';
import { TimetableService } from './timetable.service';

/**
 * Sinf dars jadvali (panel). Ko'rish, haftani saqlash va darsning o'qituvchisi — rahbar telefoniga ham (`@MobileAllowed('leader')`,
 * direktor / admin / zavuch, butun maktab — `MOBILE_LEADER_PERMISSIONS`); qayta tasdiqsiz (tez-tez operativ tahrir).
 * Ruxsat guard'da ham, servisda ham (sinf doirasi — servisda).
 */
@ApiTags('School - Timetable')
@SchoolAuth()
@Controller('school/timetable')
export class TimetableController {
  constructor(private readonly timetable: TimetableService) {}

  @Get('classes/:classId')
  @MobileAllowed('leader')
  @SchoolPermissions('classes.view')
  @ApiOperation({ summary: 'Sinf dars jadvali + smena davrlari' })
  get(@Actor() actor: SchoolActor, @Param('classId') classId: string) {
    return this.timetable.get(actor, classId);
  }

  @Put('classes/:classId')
  @MobileAllowed('leader')
  @SchoolPermissions('timetable.manage')
  @ApiOperation({ summary: "Sinfning butun haftalik jadvalini almashtirish (atomik)" })
  replace(@Actor() actor: SchoolActor, @Param('classId') classId: string, @Body() body: unknown) {
    return this.timetable.replace(actor, classId, body);
  }

  @Patch('lessons/:lessonId/teacher')
  @MobileAllowed('leader')
  @SchoolPermissions('teaching.manage')
  @ApiOperation({ summary: "Darsning o'qituvchisi: qo'lda bog'lash yoki avtomatik tanlovga qaytarish (teaching.manage)" })
  pinTeacher(@Actor() actor: SchoolActor, @Param('lessonId') lessonId: string, @Body() body: unknown) {
    return this.timetable.pinTeacher(actor, lessonId, body);
  }
}

/**
 * Dars o'rinbosarlari (TZ U37, P29c): 1-dars yo'qlamasini o'rinbosar oladi. Panel va rahbar telefoni, `timetable.manage`
 * (qayta tasdiqsiz).
 */
@ApiTags('School - Timetable')
@SchoolAuth()
@Controller('school/timetable/substitutions')
export class SubstitutionsController {
  constructor(private readonly substitutions: SubstitutionsService) {}

  @Get()
  @MobileAllowed('leader')
  @SchoolPermissions('timetable.manage')
  @ApiOperation({ summary: "Bugundan boshlab tayinlangan o'rinbosarlar (?classId) va tanlov uchun xodimlar" })
  list(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.substitutions.list(actor, query);
  }

  @Post()
  @MobileAllowed('leader')
  @SchoolPermissions('timetable.manage')
  @ApiOperation({ summary: "O'rinbosar tayinlash: { classId, date, periodNo, staffId } (jurnalda)" })
  create(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.substitutions.create(actor, body);
  }

  @Delete(':id')
  @MobileAllowed('leader')
  @SchoolPermissions('timetable.manage')
  @ApiOperation({ summary: "O'rinbosarni olib tashlash (o'tgan kunniki — 409; jurnalda)" })
  remove(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.substitutions.remove(actor, id);
  }
}

/** Parvoz Growth bola ilovasi: kunlik dars jadvali. */
@ApiTags('School (child app)')
@ApiBearerAuth('consumer-jwt')
@UseGuards(ConsumerJwtAuthGuard, RolesGuard)
@Roles('CHILD')
@Controller('child/school/timetable')
export class TimetableChildController {
  constructor(private readonly timetable: TimetableChildService) {}

  @Get()
  @ApiOperation({ summary: 'Sinfimning kunlik dars jadvali (?date=YYYY-MM-DD, bo\'sh — bugun)' })
  day(@CurrentUser() user: JwtPayload, @Query() query: Record<string, unknown>) {
    return this.timetable.day(user.userId, query);
  }
}
