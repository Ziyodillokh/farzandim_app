// Xodim kirish ma'lumotlarini tekshirish — panel (`/auth/login`) va «Parvoz Ustoz» zaxira kirishi (`/auth/mobile/login`,
// TZ U02) uchun YAGONA qoida: maktab kodi + login + parol, ketma-ket xatolarda vaqtincha blok, TOTP (kod ikkinchi marta
// o'tmaydi — TZ P02). Mavjud bo'lmagan login ham bir xil vaqt oladi (login borligi oshkor bo'lmaydi).

import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { SchoolStaff } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { msg } from '../common/school-zod';
import { SchoolTotpService } from './school-totp.service';

/** Ketma-ket xato kirishlar va blok muddati. */
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;
export const STAFF_BCRYPT_ROUNDS = 12;

/** Mavjud bo'lmagan login uchun ham bir xil vaqt sarflansin (bir marta hisoblanadi). */
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hash('parvoz-dummy-password', STAFF_BCRYPT_ROUNDS));

export const loginSchema = z.object({
  school: z.string().trim().toLowerCase().min(2, msg.required).max(40),
  username: z.string().trim().toLowerCase().min(1, msg.required).max(40),
  password: z.string().min(1, msg.required).max(200),
  totp: z.string().trim().regex(/^\d{6}$/).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;

@Injectable()
export class SchoolCredentialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly totp: SchoolTotpService,
  ) {}

  /**
   * Maktab, login va parol: blokda — 429 LOCKED; noto'g'ri, nofaol xodim yoki maktab — 401 INVALID_CREDENTIALS
   * (xato sanaladi). Natija — parol to'g'ri bo'lgan faol xodim (TOTP hali tekshirilmagan).
   */
  async verifyPassword(data: LoginInput): Promise<SchoolStaff> {
    const school = await this.prisma.school.findUnique({ where: { code: data.school } });
    const staff = school
      ? await this.prisma.schoolStaff.findUnique({
          where: { schoolId_username: { schoolId: school.id, username: data.username } },
        })
      : null;

    if (staff) this.assertNotLocked(staff);

    const passwordOk = await bcrypt.compare(data.password, staff?.passwordHash ?? (await getDummyHash()));
    if (!school || !staff || !staff.passwordHash || !passwordOk || !staff.active || school.status !== 'ACTIVE') {
      if (staff) await this.recordFailure(staff.id);
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' });
    }
    return staff;
  }

  /** Ketma-ket xatolardan keyin blokda — 429 LOCKED (panel kirishi, zaxira kirish va rahbarning QR ulanishi uchun bir hisob). */
  assertNotLocked(staff: Pick<SchoolStaff, 'lockedUntil'>): void {
    if (!staff.lockedUntil || staff.lockedUntil <= new Date()) return;
    throw new HttpException(
      {
        code: 'LOCKED',
        message: 'Too many failed attempts',
        retryAfterSeconds: Math.ceil((staff.lockedUntil.getTime() - Date.now()) / 1000),
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  /** TOTP kodi: yo'q — 401 TOTP_REQUIRED; noto'g'ri — 401 TOTP_INVALID (sanaladi); ishlatilgan to'g'ri kod sanalmaydi. */
  async verifyTotp(staff: SchoolStaff, code: string | undefined): Promise<void> {
    if (!code) throw new UnauthorizedException({ code: 'TOTP_REQUIRED', message: 'Two-factor code required' });
    const check = await this.totp.consume(staff, code);
    if (check === 'OK') return;
    // Ishlatilgan to'g'ri kod (ikki marta bosish, yoqishdagi kod) bloklashga sanalmaydi — kod topilmagan.
    if (check === 'INVALID') await this.recordFailure(staff.id);
    throw new UnauthorizedException({ code: 'TOTP_INVALID', message: 'Invalid two-factor code' });
  }

  /** Muvaffaqiyatli kirish: xato hisobi va blok tozalanadi. */
  async recordSuccess(staffId: string): Promise<void> {
    await this.prisma.schoolStaff.update({
      where: { id: staffId },
      data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
  }

  /** Atomik hisob: parallel noto'g'ri urinishlar ham bloklashga yetadi (eski qiymatdan yozilmaydi). */
  private async recordFailure(staffId: string): Promise<void> {
    const { failedLogins } = await this.prisma.schoolStaff.update({
      where: { id: staffId },
      data: { failedLogins: { increment: 1 } },
      select: { failedLogins: true },
    });
    if (failedLogins < MAX_FAILED_LOGINS) return;
    await this.prisma.schoolStaff.updateMany({
      where: { id: staffId, failedLogins: { gte: MAX_FAILED_LOGINS } },
      data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
    });
  }
}
