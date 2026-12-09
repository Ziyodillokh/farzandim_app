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
import { MobileRouteKind, SCHOOL_MOBILE_ALLOWED_KEY, SCHOOL_PERMISSIONS_KEY, SCHOOL_TEMP_PASSWORD_OK_KEY, SCHOOL_TOTP_SETUP_OK_KEY, SchoolPermission } from './permissions';
import type { SchoolActor } from './school-actor';
import { SchoolMobileResponseInterceptor } from './mobile-response.interceptor';
import { SchoolAuthGuard } from './school-auth.guard';
import { SchoolStaffThrottlerGuard } from './school-staff-throttler.guard';
import { SchoolStepUpInterceptor } from './step-up.interceptor';

export { StepUp } from './step-up.interceptor';

/** Kamida bitta ruxsat talab qilinadi (bo'sh — faqat kirgan xodim). */
export const SchoolPermissions = (...permissions: SchoolPermission[]) =>
  SetMetadata(SCHOOL_PERMISSIONS_KEY, permissions);

/**
 * Controller / route — maktab xodimi tokeni bilan; mobil sessiya faqat `@MobileAllowed()` yo'llarga va mobil javobda
 * maxfiy kalit bo'lmaydi (TZ P06); xodim boshiga so'rov va yozish limitlari (TZ P07); `Idempotency-Key` sarlavhali
 * yozishlar bir marta bajariladi (TZ P10); `@StepUp()` yo'llarda telefon qayta tasdiq imzosini yuboradi (TZ U62).
 */
export const SchoolAuth = () =>
  applyDecorators(
    UseGuards(SchoolAuthGuard, SchoolStaffThrottlerGuard),
    // Tashqi — mobil javob himoyasi (saqlangan, qayta qaytgan javob ham tekshiriladi), keyin idempotentlik, ichki — qayta
    // tasdiq (saqlangan javob qaytganda barmoq izi qayta so'ralmaydi).
    UseInterceptors(SchoolMobileResponseInterceptor, SchoolIdempotencyInterceptor, SchoolStepUpInterceptor),
    Throttle({ schoolStaff: STAFF_REQUEST_LIMIT, schoolStaffWrite: STAFF_WRITE_LIMIT }),
    ApiBearerAuth('school-jwt'),
  );

/**
 * «Parvoz Ustoz» ilovasi (MOBILE sessiya) chaqira oladigan yo'l (TZ P06). Qolgan barcha yo'llar mobil sessiyaga
 * 403 MOBILE_NOT_ALLOWED. `'leader'` — faqat rahbar sessiyasiga (TZ U52); boshqa telefon sessiyasiga 403
 * MOBILE_LEADER_ONLY, rol ruxsati bo'lsa ham. Ro'yxat `mobile-routes.ts` da qotirilgan va testda tekshiriladi: belgini u
 * yerga ham qo'shing.
 */
export const MobileAllowed = (kind: MobileRouteKind = 'any') => SetMetadata(SCHOOL_MOBILE_ALLOWED_KEY, kind);

/** Vaqtinchalik parol bilan ham ishlaydigan yo'l (qolganlari parol almashtirilguncha 403). */
export const AllowTempPassword = () => SetMetadata(SCHOOL_TEMP_PASSWORD_OK_KEY, true);

/** Q13: 2FA hali yoqilmagan direktor / admin ham chaqira oladi (`WebTotpPolicy`). */
export const AllowTotpSetup = () => SetMetadata(SCHOOL_TOTP_SETUP_OK_KEY, true);

export const Actor = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SchoolActor =>
    ctx.switchToHttp().getRequest<{ schoolActor: SchoolActor }>().schoolActor,
);
