import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { TeachingService } from './teaching.service';

/** «Dars yuklamasi» (panel): xodim × sinf × fan [× guruh] × muddat. Ruxsat — `teaching.manage` (servisda). */
@ApiTags('School - Teaching')
@SchoolAuth()
@Controller('school/teaching-assignments')
export class TeachingController {
  constructor(private readonly teaching: TeachingService) {}

  @Get()
  @ApiOperation({ summary: "Dars yuklamasi ro'yxati (?classId, ?staffId, ?status=active|all; standart — active)" })
  list(@Actor() actor: SchoolActor, @Query() query: unknown) {
    return this.teaching.list(actor, query);
  }

  @Post()
  @ApiOperation({ summary: 'Yangi dars yuklamasi (fan majburiy; startsOn bo\'sh — bugun, Toshkent)' })
  create(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.teaching.create(actor, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Fan / guruh / tugash sanasini o\'zgartirish (endsOn — yuklamani tugatish)' })
  update(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.teaching.update(actor, id, body);
  }
}
