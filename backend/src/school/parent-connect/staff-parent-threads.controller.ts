import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, MobileAllowed, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { StaffThreadsService } from './staff-threads.service';

/**
 * Maktab paneli va «Parvoz Ustoz» (TZ U15, U16): ota-onalar xodimning o'ziga yozgan xabarlari — faqat o'z suhbatlari
 * (`self`), shuning uchun telefonga ham ochiq; «Rahbariyatga bildirish» — adresatning o'zi.
 */
@ApiTags('School - Parent threads')
@SchoolAuth()
@Controller('school/parent-threads')
export class StaffParentThreadsController {
  constructor(private readonly threads: StaffThreadsService) {}

  @Get()
  @MobileAllowed()
  list(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.threads.list(actor, query);
  }

  @Get('summary')
  @MobileAllowed()
  summary(@Actor() actor: SchoolActor) {
    return this.threads.summary(actor);
  }

  @Get(':id')
  @MobileAllowed()
  get(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.threads.get(actor, id);
  }

  @Post(':id/messages')
  @MobileAllowed()
  reply(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.threads.reply(actor, id, body);
  }

  @Post(':id/read')
  @MobileAllowed()
  @HttpCode(HttpStatus.OK)
  read(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.threads.markRead(actor, id);
  }

  /** «Rahbariyatga bildirish» (TZ U16): shu suhbat direktor bilan ulashiladi, auditga yoziladi. */
  @Post(':id/escalate')
  @MobileAllowed()
  @HttpCode(HttpStatus.OK)
  escalate(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.threads.escalate(actor, id);
  }

  @Post(':id/status')
  @MobileAllowed()
  @HttpCode(HttpStatus.OK)
  status(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.threads.setStatus(actor, id, body);
  }
}
