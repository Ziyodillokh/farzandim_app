// Maktab modullari umumiy poydevori: token xizmati, guard, audit, shifrlash, Idempotency-Key ombori.
// Har bir maktab moduli shuni import qiladi (`@SchoolAuth()` ishlashi uchun).

import { Module } from '@nestjs/common';
import { DatabaseModule } from '../common/database/database.module';
import { SchoolAuthGuard } from './auth/school-auth.guard';
import { SchoolTokensService } from './auth/school-tokens.service';
import { SchoolAuditService } from './common/school-audit.service';
import { SchoolCryptoService } from './common/school-crypto.service';
import { SchoolIdempotencyService } from './common/idempotency/school-idempotency.service';

@Module({
  imports: [DatabaseModule],
  providers: [SchoolTokensService, SchoolAuthGuard, SchoolAuditService, SchoolCryptoService, SchoolIdempotencyService],
  exports: [DatabaseModule, SchoolTokensService, SchoolAuthGuard, SchoolAuditService, SchoolCryptoService, SchoolIdempotencyService],
})
export class SchoolCoreModule {}
