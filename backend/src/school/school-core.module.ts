// Maktab modullari umumiy poydevori: token xizmati, guard, audit, shifrlash, Idempotency-Key ombori.
// Har bir maktab moduli shuni import qiladi (`@SchoolAuth()` ishlashi uchun).

import { Module } from '@nestjs/common';
import { DatabaseModule } from '../common/database/database.module';
import { AppVersionModule } from '../modules/app-version/app-version.module';
import { SchoolAuthGuard } from './auth/school-auth.guard';
import { WebTotpPolicy } from './auth/web-totp.policy';
import { SchoolTokensService } from './auth/school-tokens.service';
import { SchoolAuditService } from './common/school-audit.service';
import { SchoolCryptoService } from './common/school-crypto.service';
import { SchoolIdempotencyService } from './common/idempotency/school-idempotency.service';
import { MobileVersionPolicy } from './mobile/mobile-version.policy';

@Module({
  imports: [DatabaseModule, AppVersionModule],
  providers: [SchoolTokensService, SchoolAuthGuard, SchoolAuditService, SchoolCryptoService, SchoolIdempotencyService, MobileVersionPolicy, WebTotpPolicy],
  exports: [DatabaseModule, SchoolTokensService, SchoolAuthGuard, SchoolAuditService, SchoolCryptoService, SchoolIdempotencyService, MobileVersionPolicy, WebTotpPolicy],
})
export class SchoolCoreModule {}
