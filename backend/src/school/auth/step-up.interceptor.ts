// Sezgir amallarda qayta tasdiq (TZ U62): ilova barmoq izi / PIN so'raydi, so'ng so'rovni qurilma kaliti bilan imzolaydi va
// `X-Step-Up: <timestamp>.<nonce>.<imzo>` sarlavhasida yuboradi. Server imzoni sessiyaning qurilma kaliti bilan tekshiradi
// (imzolanadigan matn — `stepUpSigningInput`: sessiya, metod + yo'l, vaqt, nonce), nonce bir martalik. O'g'irlangan access
// token yolg'iz o'zi bunday amalni bajara olmaydi. Faqat `@StepUp()` belgili yo'llar va faqat MOBILE sessiya; panel o'zgarmaydi.
//
// Idempotentlik interceptor'idan KEYIN (ichkarida) turadi: javobi yo'qolgan so'rov o'sha `Idempotency-Key` bilan qayta
// yuborilsa, saqlangan javob qaytadi va barmoq izi qayta so'ralmaydi; boshqa kalit bilan takror esa nonce'ga uriladi.

import { CallHandler, ExecutionContext, ForbiddenException, Injectable, NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { from, mergeMap, Observable } from 'rxjs';
import { PrismaService } from '../../common/database/prisma.service';
import { isUniqueViolation } from '../attendance/attendance-lookups';
import { stepUpSigningInput, verifyDeviceSignature } from '../mobile/mobile-device-key';
import { REFRESH_CLOCK_SKEW_MS } from '../mobile/mobile-session-policy';
import type { SchoolActor } from './school-actor';

export const STEP_UP_HEADER = 'x-step-up';
export const SCHOOL_STEP_UP_KEY = 'school:stepUp';

/** Yo'l telefonda qayta tasdiq talab qiladi (TZ U62). `mobile-routes.ts` da `stepUp: true` bilan birga. */
export const StepUp = () => SetMetadata(SCHOOL_STEP_UP_KEY, true);

const HEADER_PATTERN = /^(\d{10,15})\.([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9+/_-]{40,200}={0,2})$/;

export interface StepUpProof {
  timestamp: number;
  nonce: string;
  signature: string;
}

export function parseStepUpHeader(value: unknown): StepUpProof | null {
  if (typeof value !== 'string') return null;
  const match = HEADER_PATTERN.exec(value.trim());
  if (!match) return null;
  return { timestamp: Number(match[1]), nonce: match[2]!, signature: match[3]! };
}

interface StepUpRequest {
  method: string;
  url: string;
  headers: Record<string, string | string[] | undefined>;
  schoolActor?: SchoolActor;
}

@Injectable()
export class SchoolStepUpInterceptor implements NestInterceptor {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<StepUpRequest>();
    const required = this.reflector.getAllAndOverride<boolean | undefined>(SCHOOL_STEP_UP_KEY, [context.getHandler(), context.getClass()]);
    if (!required || req.schoolActor?.channel !== 'MOBILE') return next.handle();
    return from(this.verify(req, req.schoolActor)).pipe(mergeMap(() => next.handle()));
  }

  /** Sarlavha yo'q / buzuq — 403 STEP_UP_REQUIRED; imzo, vaqt yoki takror — 403 STEP_UP_INVALID (vaqtda `serverTime`). */
  private async verify(req: StepUpRequest, actor: SchoolActor): Promise<void> {
    const proof = parseStepUpHeader(req.headers[STEP_UP_HEADER]);
    if (!proof) throw new ForbiddenException({ code: 'STEP_UP_REQUIRED', message: 'Confirm with fingerprint or PIN' });
    const now = Date.now();
    if (Math.abs(proof.timestamp - now) > REFRESH_CLOCK_SKEW_MS) throw invalidProof({ serverTime: now });

    const session = await this.prisma.schoolStaffSession.findUnique({ where: { id: actor.sessionId }, select: { devicePublicKey: true } });
    const path = req.url.split('?')[0] ?? '';
    const input = stepUpSigningInput(actor.sessionId, req.method, path, proof.timestamp, proof.nonce);
    if (!session?.devicePublicKey || !verifyDeviceSignature(session.devicePublicKey, input, proof.signature)) throw invalidProof();
    try {
      await this.prisma.schoolMobileRefreshNonce.create({ data: { sessionId: actor.sessionId, nonce: proof.nonce } });
    } catch (error) {
      if (isUniqueViolation(error)) throw invalidProof();
      throw error;
    }
  }
}

function invalidProof(extra: Record<string, unknown> = {}): ForbiddenException {
  return new ForbiddenException({ code: 'STEP_UP_INVALID', message: 'Confirmation is invalid — confirm again', ...extra });
}
