// `Idempotency-Key` sarlavhali xodim yozish so'rovi (TZ P10): birinchisi bajariladi va natijasi saqlanadi, xuddi
// shu kalitli qayta so'rov handler'ga yetmaydi — o'sha natija (yoki o'sha qat'iy xato) qaytadi. Sarlavhasiz va
// o'qish so'rovlari o'zgarishsiz o'tadi. `@SchoolAuth()` orqali har bir xodim yo'liga qo'yiladi (guard'lardan keyin).

import { CallHandler, ExecutionContext, HttpException, HttpStatus, Injectable, Logger, NestInterceptor, SetMetadata } from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { catchError, from, mergeMap, Observable, of } from 'rxjs';
import type { SchoolActor } from '../../auth/school-actor';
import { SchoolIdempotencyService } from './school-idempotency.service';

export const IDEMPOTENCY_HEADER = 'idempotency-key';
/** UUID yoki 8–64 belgili `[A-Za-z0-9_-]` — ilova UUID v4 yuboradi. */
const KEY_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const SKIP_IDEMPOTENCY_KEY = 'school:skipIdempotency';

/** Yo'l / controller ombordan tashqarida: kirish va 2FA (parol, kod, sir) — qayta yuborishda saqlangan javob kerak emas. */
export const SkipIdempotency = () => SetMetadata(SKIP_IDEMPOTENCY_KEY, true);

interface StaffRequest {
  method: string;
  url: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  schoolActor?: SchoolActor;
}

@Injectable()
export class SchoolIdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(SchoolIdempotencyInterceptor.name);

  constructor(
    private readonly store: SchoolIdempotencyService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<StaffRequest>();
    const raw = req.headers[IDEMPOTENCY_HEADER];
    if (raw === undefined || READ_METHODS.has(req.method.toUpperCase()) || !req.schoolActor) return next.handle();
    const skipped = this.reflector.getAllAndOverride<boolean>(SKIP_IDEMPOTENCY_KEY, [context.getHandler(), context.getClass()]);
    if (skipped || !this.store.isAvailable()) return next.handle();
    const key = Array.isArray(raw) ? raw[0] : raw;
    if (!key || !KEY_PATTERN.test(key)) {
      throw new HttpException({ code: 'VALIDATION', message: 'idempotencyKey: errors.form.invalid' }, HttpStatus.BAD_REQUEST);
    }
    const request = { method: req.method.toUpperCase(), path: req.url, body: req.body };
    const successStatus = successStatusOf(context, request.method);

    return from(this.store.claim(req.schoolActor.staffId, key, request)).pipe(
      mergeMap((claim) => {
        if (claim.kind === 'replay') {
          if (claim.statusCode >= 400) throw new HttpException(claim.response as Record<string, unknown>, claim.statusCode);
          return of(claim.response ?? undefined);
        }
        // Natijani saqlash xatosi so'rovni buzmaydi: amal bajarilgan — mijozga o'z javobi qaytadi (qayd — jurnalda).
        return next.handle().pipe(
          mergeMap(async (body: unknown) => {
            await this.store.complete(claim.id, successStatus, body).catch((e: unknown) => this.logFailure('complete', e));
            return body;
          }),
          catchError(async (error: unknown) => {
            await this.store.settleError(claim.id, error).catch((e: unknown) => this.logFailure('settle', e));
            throw error;
          }),
        );
      }),
    );
  }

  private logFailure(stage: string, error: unknown): void {
    this.logger.error(`idempotency ${stage} failed`, error instanceof Error ? error.stack : String(error));
  }
}

/** Yo'lning muvaffaqiyatli javob kodi (`@HttpCode` yoki Nest standarti: POST — 201, boshqalar — 200). */
function successStatusOf(context: ExecutionContext, method: string): number {
  const declared = Reflect.getMetadata(HTTP_CODE_METADATA, context.getHandler()) as number | undefined;
  return declared ?? (method === 'POST' ? HttpStatus.CREATED : HttpStatus.OK);
}
