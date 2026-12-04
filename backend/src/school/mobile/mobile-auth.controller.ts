// «Parvoz Ustoz» kirish yo'llari (TZ U02, U03, U05, U06). Tokenlar so'rov / javob TANASIDA (cookie yo'q) — ilova ularni
// xavfsiz omborda saqlaydi. Shartnoma: `docs/USTOZ-AUTH-API.md`.

import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { FastifyRequest } from 'fastify';
import { SCHOOL_LOGIN_LIMIT, SCHOOL_REFRESH_IP_LIMIT, SCHOOL_REFRESH_LIMIT } from '../../common/throttle/throttle.config';
import { Actor, MobileAllowed, SchoolAuth } from '../auth/decorators';
import { SchoolActor } from '../auth/school-actor';
import { SessionMeta } from '../auth/school-auth.service';
import { ActivationService } from './activation.service';
import { MobileAuthService } from './mobile-auth.service';
import { MobileRefreshThrottlerGuard } from './mobile-refresh-throttler.guard';
import { StaffSessionsService } from './staff-sessions.service';

@ApiTags('School - Mobile auth')
@Controller('school/auth')
export class MobileAuthController {
  constructor(
    private readonly mobile: MobileAuthService,
    private readonly activation: ActivationService,
    private readonly sessions: StaffSessionsService,
  ) {}

  @Post('mobile/activate')
  @UseGuards(ThrottlerGuard)
  @Throttle({ schoolLogin: SCHOOL_LOGIN_LIMIT })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ilova: panel bergan bir martalik kod (QR yoki 10 belgi) bilan ulanish va qurilma kalitini bog\'lash' })
  activate(@Body() body: unknown, @Req() req: FastifyRequest) {
    return this.activation.activate(body, meta(req));
  }

  @Post('mobile/login')
  @UseGuards(ThrottlerGuard)
  @Throttle({ schoolLogin: SCHOOL_LOGIN_LIMIT })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ilova: zaxira kirish (maktab kodi + login + parol + TOTP) va qurilma kalitini bog\'lash' })
  login(@Body() body: unknown, @Req() req: FastifyRequest) {
    return this.mobile.login(body, meta(req));
  }

  @Post('mobile/refresh')
  @UseGuards(MobileRefreshThrottlerGuard)
  @Throttle({ schoolRefresh: SCHOOL_REFRESH_LIMIT, schoolRefreshIp: SCHOOL_REFRESH_IP_LIMIT })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ilova: qurilma kaliti bilan imzolangan refresh (rotatsiya)' })
  refresh(@Body() body: unknown, @Req() req: FastifyRequest) {
    return this.mobile.refresh(body, meta(req));
  }

  @Get('sessions')
  @SchoolAuth()
  @MobileAllowed()
  @ApiOperation({ summary: '«Qurilmalarim»: o\'z faol sessiyalari (panel va ilova)' })
  list(@Actor() actor: SchoolActor) {
    return this.sessions.list(actor);
  }

  @Delete('sessions/:id')
  @SchoolAuth()
  @MobileAllowed()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'O\'z sessiyasini yopish (joriysini ham — chiqish)' })
  async revoke(@Actor() actor: SchoolActor, @Param('id', ParseUUIDPipe) id: string) {
    await this.sessions.revokeOwn(actor, id);
  }
}

function meta(req: FastifyRequest): SessionMeta {
  const ua = req.headers['user-agent'];
  return { ip: req.ip, userAgent: typeof ua === 'string' ? ua : undefined };
}
