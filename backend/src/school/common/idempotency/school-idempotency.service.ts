// Xodim yozish so'rovlarining `Idempotency-Key` ombori (TZ P10). Internet uzilib, ilova xuddi shu amalni qayta
// yuborsa (dars paytida ommaviy belgilash, xabar yuborish) — amal bir marta bajariladi, qayta so'rovga birinchi
// natija qaytadi. Kalit xodim bo'yicha (boshqa xodimning shu kaliti — boshqa yozuv), 48 soat yashaydi.

import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../../common/database/prisma.service';
import { TASHKENT_TZ } from '../../../common/time/tashkent';
import { isUniqueViolation } from '../../attendance/attendance-lookups';

export const IDEMPOTENCY_TTL_MS = 48 * 3_600_000;
/** Saqlanadigan javobning eng katta hajmi; undan kattasi saqlanmaydi (kalit bo'shatiladi). */
const MAX_STORED_BYTES = 512 * 1024;
/** Faqat qat'iy natijalar saqlanadi; 401/403/429/5xx — vaqtinchalik, shu kalit bilan qayta urinish bajariladi. */
const STORED_ERROR_STATUSES = new Set([400, 404, 409, 422]);

export interface RequestFingerprint {
  method: string;
  path: string;
  body: unknown;
}

export type IdempotencyClaim = { kind: 'new'; id: string } | { kind: 'replay'; statusCode: number; response: unknown };

@Injectable()
export class SchoolIdempotencyService {
  private readonly logger = new Logger(SchoolIdempotencyService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Kalitni egallaydi (`new` — so'rovni bajarish kerak) yoki saqlangan natijani qaytaradi (`replay`).
   * Boshqa tanali so'rov — 422, hali bajarilayotgani — 409.
   */
  async claim(staffId: string, key: string, request: RequestFingerprint, now = new Date()): Promise<IdempotencyClaim> {
    const requestHash = fingerprintHash(request);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const row = await this.prisma.schoolIdempotencyKey.create({
          data: { staffId, key, method: request.method, path: request.path, requestHash },
          select: { id: true },
        });
        return { kind: 'new', id: row.id };
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }
      const existing = await this.prisma.schoolIdempotencyKey.findUnique({ where: { staffId_key: { staffId, key } } });
      if (!existing) continue; // parallel o'chirildi — yana bir urinish
      if (existing.createdAt.getTime() <= now.getTime() - IDEMPOTENCY_TTL_MS) {
        await this.prisma.schoolIdempotencyKey.deleteMany({ where: { id: existing.id } });
        continue;
      }
      if (existing.requestHash !== requestHash) {
        throw new HttpException(
          { code: 'IDEMPOTENCY_KEY_REUSED', message: 'Idempotency-Key was used for a different request' },
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      if (existing.statusCode === null) {
        throw new HttpException({ code: 'IDEMPOTENCY_IN_PROGRESS', message: 'The original request is still running' }, HttpStatus.CONFLICT);
      }
      return { kind: 'replay', statusCode: existing.statusCode, response: existing.response };
    }
    throw new HttpException({ code: 'IDEMPOTENCY_IN_PROGRESS', message: 'Idempotency-Key is busy' }, HttpStatus.CONFLICT);
  }

  /** Muvaffaqiyatli natijani saqlaydi (juda katta yoki JSON emas — fayl, oqim — bo'lsa kalitni bo'shatadi). */
  async complete(id: string, statusCode: number, body: unknown): Promise<void> {
    const response = toStorable(body);
    if (response === undefined) {
      this.logger.warn(`idempotent response not storable (${id}); key released`);
      await this.release(id);
      return;
    }
    await this.prisma.schoolIdempotencyKey.update({ where: { id }, data: { statusCode, response } });
  }

  /** Xato: qat'iy (400/404/409/422) — saqlanadi va qayta so'rovda o'sha xato qaytadi; qolganlari — kalit bo'shaydi. */
  async settleError(id: string, error: unknown): Promise<void> {
    const status = error instanceof HttpException ? error.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const response = error instanceof HttpException ? toStorable(error.getResponse()) : undefined;
    if (!STORED_ERROR_STATUSES.has(status) || response === undefined) {
      await this.release(id);
      return;
    }
    await this.prisma.schoolIdempotencyKey.update({ where: { id }, data: { statusCode: status, response } });
  }

  /** 48 soatdan eski kalitlar (har kecha 03:50, Toshkent). */
  @Cron('0 50 3 * * *', { name: 'school-idempotency-purge', timeZone: TASHKENT_TZ })
  async purgeExpired(now = new Date()): Promise<number> {
    try {
      const { count } = await this.prisma.schoolIdempotencyKey.deleteMany({
        where: { createdAt: { lte: new Date(now.getTime() - IDEMPOTENCY_TTL_MS) } },
      });
      return count;
    } catch (error) {
      this.logger.error('idempotency key purge failed', error instanceof Error ? error.stack : String(error));
      return 0;
    }
  }

  private async release(id: string): Promise<void> {
    await this.prisma.schoolIdempotencyKey.deleteMany({ where: { id } });
  }
}

/** Usul, yo'l va tana — bir xil kalit faqat aynan shu so'rov uchun. */
export function fingerprintHash(request: RequestFingerprint): string {
  return createHash('sha256').update(`${request.method}\n${request.path}\n${stableJson(request.body ?? null)}`).digest('hex');
}

/** Kalitlar tartibidan qat'i nazar bir xil satr (mijoz maydonlarni boshqa tartibda yuborsa ham bir xil so'rov). */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** JSON ustuniga yoziladigan qiymat; `undefined` — saqlab bo'lmaydi (juda katta, fayl yoki oqim). 204 javob — `null`. */
function toStorable(body: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
  if (body === undefined || body === null) return Prisma.JsonNull;
  if (Buffer.isBuffer(body) || body instanceof Uint8Array || typeof (body as { pipe?: unknown }).pipe === 'function') return undefined;
  const json = JSON.stringify(body);
  if (json === undefined) return Prisma.JsonNull;
  if (Buffer.byteLength(json) > MAX_STORED_BYTES) return undefined;
  return JSON.parse(json) as Prisma.InputJsonValue;
}
