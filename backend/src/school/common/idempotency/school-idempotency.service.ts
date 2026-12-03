// Xodim yozish so'rovlarining `Idempotency-Key` ombori (TZ P10). Internet uzilib, ilova xuddi shu amalni qayta
// yuborsa (dars paytida ommaviy belgilash, xabar yuborish) — amal bir marta bajariladi, qayta so'rovga birinchi
// natija qaytadi. Kalit xodim bo'yicha (boshqa xodimning shu kaliti — boshqa yozuv), 48 soat yashaydi.
// Saqlangan javob SHIFRLANGAN (unda vaqtinchalik parol kabi maxfiy qiymat bo'lishi mumkin), so'rov izi — kalitli
// HMAC (tanada parol bo'lishi mumkin); `SCHOOL_DATA_KEY` sozlanmagan bo'lsa ombor o'chiq (sarlavha e'tiborsiz).

import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/database/prisma.service';
import { TASHKENT_TZ } from '../../../common/time/tashkent';
import { isUniqueViolation } from '../../attendance/attendance-lookups';
import { SchoolCryptoService } from '../school-crypto.service';

export const IDEMPOTENCY_TTL_MS = 48 * 3_600_000;
/** Shu vaqtdan uzoq «bajarilmoqda» qolgan kalit — jarayon uzilgan (deploy, xato): qayta urinish uni egallaydi. */
export const IN_PROGRESS_STALE_MS = 2 * 60_000;
/** Saqlanadigan javobning eng katta hajmi; undan kattasi saqlanmaydi (kalit bo'shatiladi). */
const MAX_STORED_BYTES = 64 * 1024;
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

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: SchoolCryptoService,
  ) {}

  /** Ombor ishlaydimi — kalitsiz serverda javoblar ochiq saqlanmasligi uchun o'chiq. */
  isAvailable(): boolean {
    return this.crypto.isConfigured();
  }

  /**
   * Kalitni egallaydi (`new` — so'rovni bajarish kerak) yoki saqlangan natijani qaytaradi (`replay`).
   * Boshqa tanali so'rov — 422, hali bajarilayotgani — 409.
   */
  async claim(staffId: string, key: string, request: RequestFingerprint, now = new Date()): Promise<IdempotencyClaim> {
    const requestHash = this.crypto.mac(`idempotency\n${fingerprintPayload(request)}`);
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
      const age = now.getTime() - existing.createdAt.getTime();
      const stale = age >= IDEMPOTENCY_TTL_MS || (existing.statusCode === null && age >= IN_PROGRESS_STALE_MS);
      if (stale) {
        await this.prisma.schoolIdempotencyKey.deleteMany({ where: { id: existing.id, createdAt: existing.createdAt } });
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
      const response = this.open(existing.response);
      if (response === undefined) {
        // Ochib bo'lmadi (kalit almashgan) — yozuv yaroqsiz: so'rov yangidan bajariladi.
        await this.prisma.schoolIdempotencyKey.deleteMany({ where: { id: existing.id } });
        continue;
      }
      return { kind: 'replay', statusCode: existing.statusCode, response };
    }
    throw new HttpException({ code: 'IDEMPOTENCY_IN_PROGRESS', message: 'Idempotency-Key is busy' }, HttpStatus.CONFLICT);
  }

  /** Muvaffaqiyatli natijani saqlaydi (juda katta yoki JSON emas — fayl, oqim — bo'lsa kalitni bo'shatadi). */
  async complete(id: string, statusCode: number, body: unknown): Promise<void> {
    const response = this.seal(body);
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
    const response = error instanceof HttpException ? this.seal(error.getResponse()) : undefined;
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

  /** Javob — shifrlangan JSON satr; `undefined` — saqlab bo'lmaydi (juda katta, fayl yoki oqim). */
  private seal(body: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
    const json = toJsonText(body);
    if (json === undefined) return undefined;
    return json === null ? Prisma.JsonNull : this.crypto.encrypt(json);
  }

  /** Saqlangan javobni ochadi: `null` — bo'sh javob (204), `undefined` — ochib bo'lmadi. */
  private open(stored: Prisma.JsonValue): unknown {
    if (stored === null) return null;
    if (typeof stored !== 'string') return undefined;
    try {
      return JSON.parse(this.crypto.decrypt(stored)) as unknown;
    } catch (error) {
      this.logger.warn(`stored idempotent response unreadable: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  }
}

/** Usul, yo'l va tana — bir xil kalit faqat aynan shu so'rov uchun. */
function fingerprintPayload(request: RequestFingerprint): string {
  return `${request.method}\n${request.path}\n${stableJson(request.body ?? null)}`;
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

/** Javobning JSON matni: `null` — bo'sh (204), `undefined` — saqlab bo'lmaydi (juda katta, fayl yoki oqim). */
function toJsonText(body: unknown): string | null | undefined {
  if (body === undefined || body === null) return null;
  if (Buffer.isBuffer(body) || body instanceof Uint8Array || typeof (body as { pipe?: unknown }).pipe === 'function') return undefined;
  const json = JSON.stringify(body);
  if (json === undefined) return null;
  return Buffer.byteLength(json) > MAX_STORED_BYTES ? undefined : json;
}
