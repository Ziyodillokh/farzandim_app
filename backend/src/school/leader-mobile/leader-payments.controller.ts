import { Body, Controller, Get, Header, Param, Post, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { Actor, MobileAllowed, SchoolAuth, SchoolPermissions, StepUp } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { LeaderPaymentsService } from './leader-payments.service';

/** Rahbar telefoni — «To'lovlar» (TZ U60). Faqat rahbar sessiyasi; javob / yopish — faqat direktor (`payments.manage`). */
@ApiTags('School - Leader')
@SchoolAuth()
@Controller('school/leader/payments')
export class LeaderPaymentsController {
  constructor(private readonly payments: LeaderPaymentsService) {}

  @Get('summary')
  @MobileAllowed('leader')
  @SchoolPermissions('payments.view')
  @ApiOperation({ summary: "Oy holati: eslatmalar ko'rsatkichlari va javob kutayotgan cheklar" })
  summary(@Actor() actor: SchoolActor) {
    return this.payments.summary(actor);
  }

  @Get()
  @MobileAllowed('leader')
  @SchoolPermissions('payments.view')
  @ApiOperation({ summary: 'Oilalar (eslatmalar) — filtr, sinf, qidiruv, sahifa' })
  list(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.payments.list(actor, query);
  }

  @Get('verifications')
  @MobileAllowed('leader')
  @SchoolPermissions('payments.view')
  @ApiOperation({ summary: "Ota-ona yuborgan cheklar («to'ladim, tekshiring»)" })
  verifications(@Actor() actor: SchoolActor, @Query() query: Record<string, unknown>) {
    return this.payments.verificationList(actor, query);
  }

  @Get('verifications/:id/receipt')
  @MobileAllowed('leader')
  @SchoolPermissions('payments.view')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'Chek rasmi — Bearer bilan, backend orqali' })
  async receipt(@Actor() actor: SchoolActor, @Param('id') id: string, @Res({ passthrough: true }) reply: FastifyReply) {
    const object = await this.payments.receipt(actor, id);
    reply.header('Cache-Control', 'private, max-age=3600');
    return new StreamableFile(object.body, { type: object.contentType });
  }

  @Post('verifications/:id/answer')
  @MobileAllowed('leader')
  @StepUp()
  @SchoolPermissions('payments.manage')
  @ApiOperation({ summary: "Javob (ixtiyoriy yangi eslatma sanasi — to'lov tasdig'i): faqat direktor" })
  answer(@Actor() actor: SchoolActor, @Param('id') id: string, @Body() body: unknown) {
    return this.payments.answer(actor, id, body);
  }

  @Post('verifications/:id/close')
  @MobileAllowed('leader')
  @StepUp()
  @SchoolPermissions('payments.manage')
  @ApiOperation({ summary: 'Chekni yopish: faqat direktor' })
  close(@Actor() actor: SchoolActor, @Param('id') id: string) {
    return this.payments.close(actor, id);
  }
}
