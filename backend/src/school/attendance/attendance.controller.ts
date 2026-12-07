import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { AttendanceBoardService } from './attendance-board.service';
import { AttendanceConflictService } from './attendance-conflict.service';
import { AttendanceMarkingService } from './attendance-marking.service';

/** Maktab paneli: davomat taxtasi, sinf kuni, jonli oqim, belgilash va tuzatishlar. */
@ApiTags('School - Attendance')
@SchoolAuth()
@Controller('school/attendance')
export class AttendanceController {
  constructor(
    private readonly board: AttendanceBoardService,
    private readonly marking: AttendanceMarkingService,
    private readonly conflicts: AttendanceConflictService,
  ) {}

  @Get('board')
  getBoard(@Actor() actor: SchoolActor, @Query() query: unknown) {
    return this.board.board(actor, query);
  }

  @Get('class-options')
  classOptions(@Actor() actor: SchoolActor) {
    return this.board.classOptions(actor);
  }

  /** Sinf kartochkasi (`classes.today`) — bugungi kun; ilovada `?order=waiting` — «Kutilmoqda» yuqorida (TZ U29). */
  @Get('classes/:id/today')
  @MobileAllowed()
  @SchoolPermissions('attendance.view')
  classToday(@Actor() actor: SchoolActor, @Param('id') id: string, @Query() query: { order?: unknown } | undefined) {
    return this.board.classDay(actor, id, { order: query?.order });
  }

  @Get('classes/:id')
  classDay(@Actor() actor: SchoolActor, @Param('id') id: string, @Query() query: unknown) {
    return this.board.classDay(actor, id, query);
  }

  @Get('feed')
  feed(@Actor() actor: SchoolActor, @Query() query: unknown) {
    return this.board.feed(actor, query);
  }

  @Post('mark')
  @MobileAllowed()
  @SchoolPermissions('attendance.mark')
  @HttpCode(HttpStatus.OK)
  mark(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.marking.mark(actor, body);
  }

  @Post('corrections')
  @MobileAllowed()
  @SchoolPermissions('attendance.correct')
  @HttpCode(HttpStatus.OK)
  correct(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.marking.correct(actor, body);
  }

  @Get('corrections')
  corrections(@Actor() actor: SchoolActor) {
    return this.marking.corrections(actor);
  }

  /** Bugungi ochiq ziddiyatlar (TZ U31): karta yozuvi xodim qaroriga zid, dars vaqtida chiqib ketish. */
  @Get('conflicts')
  @MobileAllowed()
  @SchoolPermissions('attendance.correct')
  conflictList(@Actor() actor: SchoolActor, @Query() query: unknown) {
    return this.conflicts.list(actor, query);
  }

  /** Hal qilish: `{}` — tasdiqlash; `{ status, reason? }` — tuzatish bilan. */
  @Post('conflicts/:id/resolve')
  @MobileAllowed()
  @SchoolPermissions('attendance.correct')
  @HttpCode(HttpStatus.OK)
  resolveConflict(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.conflicts.resolve(actor, id, body);
  }
}
