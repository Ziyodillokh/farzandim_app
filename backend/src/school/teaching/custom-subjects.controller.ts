import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { CustomSubjectsService } from './custom-subjects.service';

/**
 * Maktabning o'z fanlari (dars yuklamasi va dars jadvali fan ro'yxatining pastida). Ruxsatlar — servisda; ro'yxat rahbar
 * telefoniga ham (jadval katagidagi fan tanlovi uchun), qo'shish / o'chirish — faqat panelda.
 */
@ApiTags('School - Teaching')
@SchoolAuth()
@Controller('school/custom-subjects')
export class CustomSubjectsController {
  constructor(private readonly subjects: CustomSubjectsService) {}

  @Get()
  @MobileAllowed('leader')
  @SchoolPermissions('teaching.manage', 'timetable.manage')
  @ApiOperation({ summary: "Maktab fanlari ro'yxati ({ id, name, inUse }), nomi bo'yicha" })
  list(@Actor() actor: SchoolActor) {
    return this.subjects.list(actor);
  }

  @Post()
  @ApiOperation({ summary: "Maktab fani qo'shish ({ name }); shu nomli fan bo'lsa — o'sha qaytadi, lug'atdagi fan — 409 SUBJECT_BUILTIN" })
  create(@Actor() actor: SchoolActor, @Body() body: unknown) {
    return this.subjects.create(actor, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Maktab fanini o'chirish (yuklamada ishlatilgan — 409 SUBJECT_IN_USE)" })
  async remove(@Actor() actor: SchoolActor, @Param('id') id: string) {
    await this.subjects.remove(actor, id);
  }
}
