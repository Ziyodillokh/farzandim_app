import { Body, Controller, Get, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { RollCallService } from './roll-call.service';

/** 1-dars yo'qlamasi (TZ U37–U40) va maktabning «kelmadi» sozlamasi (Q02). */
@ApiTags('School - Attendance')
@SchoolAuth()
@Controller('school')
export class RollCallController {
  constructor(private readonly rollCalls: RollCallService) {}

  @Get('attendance/roll-calls/current')
  @MobileAllowed()
  @ApiOperation({ summary: "Menga tegishli 1-dars yo'qlamalari: oyna ochiq yoki bugun tasdiqlangan (AUTO rejimida — bo'sh)" })
  current(@Actor() actor: SchoolActor) {
    return this.rollCalls.current(actor);
  }

  @Post('attendance/roll-calls')
  @MobileAllowed()
  @ApiOperation({ summary: "Yo'qlamani tasdiqlash: faqat istisnolar (U38); oluvchi — darsning o'qituvchisi yoki sinf rahbari" })
  confirm(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.rollCalls.confirm(actor, body);
  }

  @Get('settings/attendance')
  @ApiOperation({ summary: "«Kelmadi» rejimi (AUTO / SHADOW / ROLLCALL) va yo'qlama oynasi" })
  settings(@Actor() actor: SchoolActor) {
    return this.rollCalls.settings(actor);
  }

  @Put('settings/attendance')
  @ApiOperation({ summary: "«Kelmadi» rejimi va yo'qlama oynasini o'zgartirish (jurnalda)" })
  updateSettings(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.rollCalls.updateSettings(actor, body);
  }
}
