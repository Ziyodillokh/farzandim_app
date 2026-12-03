// Xodim 2FA (TOTP) — TZ P02:
// - sir bazada `SchoolCryptoService` bilan shifrlangan holda turadi (eski ochiq matnli sirlar ishga tushganda va
//   birinchi tekshiruvda shifrlanadi; base32 sirda nuqta bo'lmaydi, shuning uchun formatlar adashmaydi);
// - har bir kod o'z 30 soniyalik qadami bilan bir marta qabul qilinadi (RFC 6238 §5.2): qadam shartli yozuv bilan
//   egallanadi, shuning uchun parallel ikki so'rovdan faqat bittasi o'tadi.

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { SchoolStaff } from '@prisma/client';
import * as speakeasy from 'speakeasy';
import { PrismaService } from '../../common/database/prisma.service';
import { SchoolCryptoService } from '../common/school-crypto.service';

const STEP_SECONDS = 30;
/** Soat farqiga chidamlilik: oldingi va keyingi 30 soniyalik oraliq ham qabul qilinadi. */
const WINDOW = 1;
const CODE_PATTERN = /^\d{6}$/;

/** `REPLAYED` — kod to'g'ri, lekin shu (yoki keyingi) qadam allaqachon ishlatilgan: rad etiladi, ammo xato urinish emas. */
export type TotpCheck = 'OK' | 'INVALID' | 'REPLAYED';

@Injectable()
export class SchoolTotpService implements OnModuleInit {
  private readonly logger = new Logger(SchoolTotpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: SchoolCryptoService,
  ) {}

  /** Eski ochiq matnli sirlarni shifrlaydi (idempotent). Kalit sozlanmagan bo'lsa — tegmaydi. */
  async onModuleInit(): Promise<void> {
    if (!this.crypto.isConfigured()) return;
    try {
      const rows = await this.prisma.schoolStaff.findMany({ where: { totpSecret: { not: null } }, select: { id: true, totpSecret: true } });
      const legacy = rows.filter((r) => r.totpSecret !== null && !SchoolCryptoService.isEncrypted(r.totpSecret));
      for (const row of legacy) {
        await this.prisma.schoolStaff.updateMany({
          where: { id: row.id, totpSecret: row.totpSecret },
          data: { totpSecret: this.crypto.encrypt(row.totpSecret!) },
        });
      }
      if (legacy.length > 0) this.logger.log(`encrypted ${legacy.length} legacy TOTP secret(s)`);
    } catch (error) {
      this.logger.error('legacy TOTP secret encryption failed', error instanceof Error ? error.stack : String(error));
    }
  }

  /** Yangi sir: bazaga shifrlangan holda yoziladi, foydalanuvchiga (QR uchun) ochiq base32 qaytadi. */
  async createSecret(staffId: string): Promise<string> {
    const secret = speakeasy.generateSecret({ length: 20 }).base32;
    await this.prisma.schoolStaff.update({
      where: { id: staffId },
      data: { totpSecret: this.crypto.encrypt(secret), totpLastStep: null },
    });
    return secret;
  }

  /** Kodni tekshiradi va ishlatilgan deb belgilaydi: `OK` — faqat shu so'rov kodni egalladi. */
  async consume(staff: Pick<SchoolStaff, 'id' | 'totpSecret'>, code: string, nowMs = Date.now()): Promise<TotpCheck> {
    const secret = this.reveal(staff.totpSecret);
    if (!secret || !CODE_PATTERN.test(code)) return 'INVALID';
    const time = Math.floor(nowMs / 1000);
    const match = speakeasy.totp.verifyDelta({ secret, encoding: 'base32', token: code, window: WINDOW, time });
    if (!match) return 'INVALID';
    const step = Math.floor(time / STEP_SECONDS) + match.delta;
    const upgrade = staff.totpSecret !== null && !SchoolCryptoService.isEncrypted(staff.totpSecret) && this.crypto.isConfigured();
    const claimed = await this.prisma.schoolStaff.updateMany({
      where: { id: staff.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
      data: { totpLastStep: step, ...(upgrade && { totpSecret: this.crypto.encrypt(secret) }) },
    });
    return claimed.count === 1 ? 'OK' : 'REPLAYED';
  }

  /** Bazadagi qiymatdan ochiq sir: shifrlangan — ochiladi, eski ochiq matn — o'zi. Ochilmasa — null (kod o'tmaydi). */
  private reveal(stored: string | null): string | null {
    if (!stored) return null;
    if (!SchoolCryptoService.isEncrypted(stored)) return stored;
    try {
      return this.crypto.decrypt(stored);
    } catch (error) {
      this.logger.error('TOTP secret decryption failed', error instanceof Error ? error.stack : String(error));
      return null;
    }
  }
}
