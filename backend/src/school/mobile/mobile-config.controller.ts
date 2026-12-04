// «Parvoz Ustoz» ishga tushganda (kirishdan oldin ham) so'raydigan sozlama (TZ U09): eng kichik / oxirgi versiya, majburiy
// yangilanish, do'kon havolasi va server vaqti (refresh imzosi uchun soat farqi). Maktab bo'yicha o'chirish kaliti esa
// kirgandan keyin `403 APP_DISABLED` sifatida keladi.

import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { SCHOOL_REFRESH_IP_LIMIT } from '../../common/throttle/throttle.config';
import { MobileVersionPolicy } from './mobile-version.policy';

@ApiTags('School - Mobile auth')
@Controller('school/mobile')
export class MobileConfigController {
  constructor(private readonly versions: MobileVersionPolicy) {}

  @Get('config')
  @UseGuards(ThrottlerGuard)
  @Throttle({ schoolRefreshIp: SCHOOL_REFRESH_IP_LIMIT })
  @ApiOperation({ summary: 'Ilova sozlamasi: versiya (yangilanish shartmi), do\'kon havolasi, server vaqti — tokensiz' })
  config(@Query('platform') platform?: string, @Query('version') version?: string) {
    return this.versions.config(platform, version);
  }
}
