// «Parvoz Ustoz» kirish yo'llari (TZ U02, U03, U05, U06). Tokenlar so'rov / javob TANASIDA (cookie yo'q) — ilova ularni
// xavfsiz omborda saqlaydi. Shartnoma: `docs/USTOZ-AUTH-API.md`.

import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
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
import { APP_VERSION_HEADER } from './mobile-version.policy';
import { StaffPushService } from './staff-push.service';
import { StaffSessionsService } from './staff-sessions.service';

@ApiTags('School - Mobile auth')
@Controller('school/auth')
export class MobileAuthController {
  constructor(
    private readonly mobile: MobileAuthService,
    private readonly activation: ActivationService,
    private readonly sessions: StaffSessionsService,
    private readonly push: StaffPushService,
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
  @ApiOperation({ summary: 'Ilova: zaxira kirish (maktab kodi + login + parol, 2FA siz; rahbarga — 403 LEADER_CODE_ONLY) va qurilma kalitini bog\'lash' })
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

  @Put('mobile/push-token')
  @SchoolAuth()
  @MobileAllowed()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Ilova: FCM tokenini joriy sessiyaga bog\'lash (va push tili)' })
  async registerPushToken(@Actor() actor: SchoolActor, @Body() body: unknown) {
    await this.push.register(actor, body);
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
  const version = req.headers[APP_VERSION_HEADER];
  return { ip: req.ip, userAgent: typeof ua === 'string' ? ua : undefined, appVersion: typeof version === 'string' ? version : undefined };
}
