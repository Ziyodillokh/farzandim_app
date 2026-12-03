import {
  applyDecorators,
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { STAFF_REQUEST_LIMIT, STAFF_WRITE_LIMIT } from '../../common/throttle/throttle.config';
import { SchoolIdempotencyInterceptor } from '../common/idempotency/school-idempotency.interceptor';
import { SCHOOL_PERMISSIONS_KEY, SCHOOL_TEMP_PASSWORD_OK_KEY, SchoolPermission } from './permissions';
import type { SchoolActor } from './school-actor';
import { SchoolAuthGuard } from './school-auth.guard';
import { SchoolStaffThrottlerGuard } from './school-staff-throttler.guard';

/** Kamida bitta ruxsat talab qilinadi (bo'sh — faqat kirgan xodim). */
export const SchoolPermissions = (...permissions: SchoolPermission[]) =>
  SetMetadata(SCHOOL_PERMISSIONS_KEY, permissions);

/**
 * Controller / route — maktab xodimi tokeni bilan; xodim boshiga so'rov va yozish limitlari (TZ P07) va
 * `Idempotency-Key` sarlavhali yozishlar bir marta bajariladi (TZ P10).
 */
export const SchoolAuth = () =>
  applyDecorators(
    UseGuards(SchoolAuthGuard, SchoolStaffThrottlerGuard),
    UseInterceptors(SchoolIdempotencyInterceptor),
    Throttle({ schoolStaff: STAFF_REQUEST_LIMIT, schoolStaffWrite: STAFF_WRITE_LIMIT }),
    ApiBearerAuth('school-jwt'),
  );

/** Vaqtinchalik parol bilan ham ishlaydigan yo'l (qolganlari parol almashtirilguncha 403). */
export const AllowTempPassword = () => SetMetadata(SCHOOL_TEMP_PASSWORD_OK_KEY, true);

export const Actor = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SchoolActor =>
    ctx.switchToHttp().getRequest<{ schoolActor: SchoolActor }>().schoolActor,
);
