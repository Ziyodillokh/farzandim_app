// Mobil javob himoyasi (TZ P06): «Parvoz Ustoz» (MOBILE sessiya) javobida hech qachon bo'lmasligi kerak bo'lgan
// kalit topilsa — javob yuborilmaydi (500 MOBILE_RESPONSE_BLOCKED, jurnalda yo'l va kalit). Bu oxirgi to'siq: asosiy
// himoya — `@MobileAllowed()` oq ro'yxati va har bir mobil yo'lning o'z ko'rinishi (DTO). Panel (WEB) javoblariga tegmaydi.

import { CallHandler, ExecutionContext, Injectable, InternalServerErrorException, Logger, NestInterceptor } from '@nestjs/common';
import { map, Observable } from 'rxjs';
import type { SchoolActor } from './school-actor';

/** Sirlar, xeshlar, karta va kiosk kalitlari, tug'ilgan sana — telefonga hech qachon. */
export const NEVER_ON_MOBILE: ReadonlySet<string> = new Set([
  'cardKey',
  'kioskSecret',
  'totpSecret',
  'passwordHash',
  'tokenHash',
  'previousTokenHash',
  'birthDate',
]);
/** Juda katta / chuqur javobni cheksiz aylanmaslik uchun: undan katta tuzilma ham bloklanadi (xavfsiz tomonga). */
const MAX_NODES = 50_000;

/** Javobdagi birinchi taqiqlangan kalit (yo'q bo'lsa — null). Iterativ: chuqur tuzilmada stek to'lmaydi. */
export function findNeverOnMobileKey(value: unknown): string | null {
  const stack: unknown[] = [value];
  let visited = 0;
  while (stack.length > 0) {
    const node = stack.pop();
    if (node === null || typeof node !== 'object') continue;
    if (++visited > MAX_NODES) return '<too-large>';
    if (Array.isArray(node)) {
      for (const item of node) stack.push(item);
      continue;
    }
    for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
      if (NEVER_ON_MOBILE.has(key)) return key;
      stack.push(child);
    }
  }
  return null;
}

@Injectable()
export class SchoolMobileResponseInterceptor implements NestInterceptor {
  private readonly logger = new Logger(SchoolMobileResponseInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{ method: string; url: string; schoolActor?: SchoolActor }>();
    if (req.schoolActor?.channel !== 'MOBILE') return next.handle();
    return next.handle().pipe(
      map((body: unknown) => {
        const key = findNeverOnMobileKey(body);
        if (key === null) return body;
        this.logger.error(`mobile response blocked: ${req.method} ${req.url} contains "${key}"`);
        throw new InternalServerErrorException({ code: 'MOBILE_RESPONSE_BLOCKED', message: 'Response blocked for the mobile app' });
      }),
    );
  }
}
