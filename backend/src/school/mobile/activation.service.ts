// «Ilovaga ulash» (TZ U01, P12): direktor / admin panelda bir martalik kod beradi (QR va qog'ozdagi 10 belgi), o'qituvchi
// ilovada uni kiritadi — qurilma kaliti bog'lanadi va MOBILE sessiya ochiladi. Qoidalar:
// - birinchi ulanish kodi 72 soat, yangi telefon / tiklash kodi 24 soat amal qiladi; kod bir martalik;
// - 5 ta xato urinishdan keyin kod yopiladi (to'g'ri kod ham o'tmaydi);
// - yangi kod oldingi ishlatilmagan kodni bekor qiladi; tiklash kodi eski telefonni darhol chiqaradi;
// - bazada faqat HMAC xeshi; kodning o'zi faqat berilgan paytda panelga qaytadi;
// - ilovada 2FA yo'q (egasi qarori 2026-12-11): rahbar (direktor / admin, TZ U52) ham kodning o'zi bilan ulanadi va rahbar
//   sessiyasini oladi. Ishonch zanjiri — kodni bergan panel kirishi (direktor / admin uchun 2FA majburiy, Q13); direktorga
//   kodni faqat direktorning o'zi oladi (`DIRECTOR_CODE_SELF_ONLY`).

import { HttpException, HttpStatus, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma, SchoolActivationKind } from '@prisma/client';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { TASHKENT_TZ } from '../../common/time/tashkent';
import { isUniqueViolation } from '../attendance/attendance-lookups';
import { assertCan, mobileDenial, SchoolActor } from '../auth/school-actor';
import { SchoolAuthService, SessionMeta } from '../auth/school-auth.service';
import { scopeOf, staffScopeSelect } from '../auth/staff-scope';
import { SchoolAuditService } from '../common/school-audit.service';
import { SchoolCryptoService } from '../common/school-crypto.service';
import { invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import {
  activationLookup,
  activationMacInput,
  activationQrPayload,
  formatActivationCode,
  generateActivationCode,
  normalizeActivationCode,
} from './activation-code';
import { deviceSchema, MobileAuthService, MobileIssued } from './mobile-auth.service';
import { normalizeDevicePublicKey } from './mobile-device-key';
import { appDisabled, mobileError } from './mobile-errors';
import { MobileVersionPolicy } from './mobile-version.policy';
import { StaffPushService } from './staff-push.service';

const HOUR_MS = 60 * 60 * 1000;
const TTL_MS: Record<SchoolActivationKind, number> = { FIRST: 72 * HOUR_MS, RESET: 24 * HOUR_MS };
export const MAX_ACTIVATION_ATTEMPTS = 5;
const PURGE_AFTER_MS = 30 * 24 * HOUR_MS;
const LOOKUP_RETRIES = 5;

/** Eski ilova `totp` yuborsa — e'tiborsiz (zod noma'lum maydonni tashlab yuboradi). */
const activateSchema = z.object({
  code: z.string().min(1).max(80),
  device: deviceSchema,
});

/** Panelga (bir marta): kod, QR havolasi va chop etiladigan varaq ma'lumoti. */
export interface ActivationCodeView {
  code: string;
  qrPayload: string;
  kind: SchoolActivationKind;
  expiresAt: Date;
  staff: { id: string; fullName: string; position: string };
  school: { name: string; code: string };
}

@Injectable()
export class ActivationService {
  private readonly logger = new Logger(ActivationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: SchoolCryptoService,
    private readonly mobile: MobileAuthService,
    private readonly auth: SchoolAuthService,
    private readonly audit: SchoolAuditService,
    private readonly push: StaffPushService,
    private readonly versions: MobileVersionPolicy,
  ) {}

  /**
   * Panel (va rahbar telefoni): xodimga ulanish kodi. Direktorga kodni faqat direktorning O'ZI oladi — admin ham, boshqa
   * direktor ham emas (403 DIRECTOR_CODE_SELF_ONLY): kod ilovada 2FA siz rahbar rejimini ochadi, direktorning ishonch
   * zanjiri esa faqat uning o'z panel kirishi (2FA, Q13). Platforma operatori (admin-web) xodim kodini bermaydi.
   */
  async issue(actor: SchoolActor, staffId: string): Promise<ActivationCodeView> {
    assertCan(actor, 'staff.appAccess');
    const target = await this.prisma.schoolStaff.findFirst({
      where: { id: staffId, schoolId: actor.schoolId },
      select: {
        id: true,
        fullName: true,
        position: true,
        role: true,
        active: true,
        school: { select: { name: true, code: true } },
        ...staffScopeSelect(),
      },
    });
    if (!target) throw notFound('staff');
    if (target.role === 'DIRECTOR' && target.id !== actor.staffId) throw directorCodeSelfOnly();
    if (!target.active) throw conflictCode('STAFF_INACTIVE', 'Staff member is inactive');
    const denial = mobileDenial(target.role, scopeOf(target));
    if (denial) throw conflictCode(denial, 'Mobile access is not available for this staff member');

    const { code, expiresAt, kind } = await this.createCode(actor, target.id);
    // Tiklash kodi eski telefonni chiqardi — u darhol tozalanadi.
    if (kind === 'RESET') await this.push.wipeRevoked(target.id);
    await this.audit.write(actor, {
      module: 'STAFF',
      action: 'staff.appCode',
      summary: `«Parvoz Employees» ulanish kodi berildi: ${target.fullName}`,
      entityId: target.id,
      params: { name: target.fullName, kind },
    });
    return {
      code: formatActivationCode(code),
      qrPayload: activationQrPayload(code),
      kind,
      expiresAt,
      staff: { id: target.id, fullName: target.fullName, position: target.position },
      school: { name: target.school.name, code: target.school.code },
    };
  }

  /**
   * Ilova: kod bilan ulanish — qurilma kaliti bog'lanadi, MOBILE sessiya ochiladi. TOTP so'ralmaydi (hech bir rolga):
   * rahbar kodning o'zi bilan rahbar sessiyasini oladi.
   */
  async activate(input: unknown, meta: SessionMeta): Promise<MobileIssued> {
    const data = parseOrThrow(activateSchema, input);
    // Eski ilova kodni sarflamaydi — avval yangilanadi.
    await this.versions.assertSupported(data.device.platform, data.device.appVersion);
    const publicKey = normalizeDevicePublicKey(data.device.publicKey);
    if (!publicKey) throw invalid('device.publicKey: errors.mobile.deviceKey');
    const code = normalizeActivationCode(data.code);
    if (!code) throw activationError('ACTIVATION_INVALID');

    const row = await this.prisma.schoolStaffActivationCode.findUnique({ where: { lookup: activationLookup(code) } });
    if (!row) throw activationError('ACTIVATION_INVALID');
    if (row.usedAt || row.revokedAt) throw activationError('ACTIVATION_USED');
    if (row.expiresAt <= new Date()) throw activationError('ACTIVATION_EXPIRED');
    // Urinish taqqoslashdan OLDIN atomik band qilinadi: parallel so'rovlar ham 5 tadan ortiq taxmin qila olmaydi.
    const reserved = await this.prisma.schoolStaffActivationCode.updateMany({
      where: { id: row.id, usedAt: null, revokedAt: null, attempts: { lt: MAX_ACTIVATION_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (reserved.count !== 1) throw activationError(await this.deadState(row.id));
    if (!this.matches(code, row.secretHash)) throw activationError(await this.missState(row.id));

    const staff = await this.prisma.schoolStaff.findUnique({
      where: { id: row.staffId },
      select: { id: true, schoolId: true, role: true, active: true, school: { select: { status: true, ustozEnabled: true } }, ...staffScopeSelect() },
    });
    if (!staff || !staff.active) throw mobileError(HttpStatus.FORBIDDEN, 'STAFF_INACTIVE', 'Staff member is inactive');
    if (staff.school.status !== 'ACTIVE') throw mobileError(HttpStatus.FORBIDDEN, 'SCHOOL_SUSPENDED', 'School is suspended');
    if (!staff.school.ustozEnabled) throw appDisabled();
    const denial = mobileDenial(staff.role, scopeOf(staff));
    if (denial) throw mobileError(HttpStatus.FORBIDDEN, denial, 'Mobile access is not available');

    // Kodni egallash va sessiya — bitta tranzaksiya, xodim qulfi ostida: parallel ikkinchi so'rov kodni egallay olmaydi,
    // sessiya yaratilmasa kod kuymaydi, tiklash kodi bilan poyga bo'lsa eski kod sessiya ochib qololmaydi.
    const issued = await this.mobile.openSession(staff, publicKey, data.device, meta, {
      within: async (tx) => {
        await lockStaffApp(tx, staff.id);
        const claimed = await tx.schoolStaffActivationCode.updateMany({
          where: { id: row.id, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
          data: { usedAt: new Date() },
        });
        if (claimed.count !== 1) throw activationError('ACTIVATION_USED');
      },
    });
    await this.audit.write(await this.auth.auditActor(staff.id, meta, issued.sessionId, 'MOBILE'), {
      module: 'AUTH',
      action: 'auth.mobileActivate',
      summary: `Ilovaga kod bilan ulandi: ${data.device.name}`,
      params: { device: data.device.name },
    });
    return issued;
  }

  /** 30 kundan eski kodlar (ishlatilgan, bekor qilingan yoki muddati o'tgan) o'chiriladi — har kecha. */
  @Cron('0 45 3 * * *', { name: 'school-activation-code-purge', timeZone: TASHKENT_TZ })
  async purgeOld(now = new Date()): Promise<number> {
    try {
      const { count } = await this.prisma.schoolStaffActivationCode.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - PURGE_AFTER_MS) } } });
      return count;
    } catch (error) {
      this.logger.error('activation code purge failed', error instanceof Error ? error.stack : String(error));
      return 0;
    }
  }

  // ── Ichki ──────────────────────────────────────────────────────────

  /** Ilgari telefon ulangan yoki kod ishlatilgan bo'lsa — tiklash (24 soat), aks holda birinchi ulanish (72 soat). */
  private async kindFor(tx: Prisma.TransactionClient, staffId: string): Promise<SchoolActivationKind> {
    const sessions = await tx.schoolStaffSession.count({ where: { staffId, channel: 'MOBILE' } });
    const used = sessions > 0 ? 0 : await tx.schoolStaffActivationCode.count({ where: { staffId, usedAt: { not: null } } });
    return sessions > 0 || used > 0 ? 'RESET' : 'FIRST';
  }

  /**
   * Xodim qulfi ostida: oldingi ochiq kod bekor qilinadi, tiklashda eski telefon darhol chiqariladi, yangi kod yoziladi
   * (parallel ikki bosish ikkita jonli kod qoldirmaydi). Qidiruv kaliti to'qnashsa — butun tranzaksiya qayta.
   */
  private async createCode(actor: SchoolActor, staffId: string): Promise<{ code: string; expiresAt: Date; kind: SchoolActivationKind }> {
    for (let attempt = 1; ; attempt++) {
      const code = generateActivationCode();
      try {
        return await this.prisma.$transaction(async (tx) => {
          await lockStaffApp(tx, staffId);
          const kind = await this.kindFor(tx, staffId);
          const now = new Date();
          const expiresAt = new Date(now.getTime() + TTL_MS[kind]);
          await tx.schoolStaffActivationCode.updateMany({ where: { staffId, usedAt: null, revokedAt: null }, data: { revokedAt: now } });
          if (kind === 'RESET') {
            await tx.schoolStaffSession.updateMany({ where: { staffId, channel: 'MOBILE', revokedAt: null }, data: { revokedAt: now } });
          }
          await tx.schoolStaffActivationCode.create({
            data: {
              schoolId: actor.schoolId,
              staffId,
              lookup: activationLookup(code),
              secretHash: this.crypto.mac(activationMacInput(code)),
              kind,
              expiresAt,
              createdById: actor.staffId,
            },
          });
          return { code, expiresAt, kind };
        });
      } catch (error) {
        if (!isUniqueViolation(error) || attempt >= LOOKUP_RETRIES) throw error;
      }
    }
  }

  private matches(code: string, storedHash: string): boolean {
    const actual = Buffer.from(this.crypto.mac(activationMacInput(code)), 'hex');
    const expected = Buffer.from(storedHash, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  /** Band qilingan urinish noto'g'ri chiqdi: shu bilan chegara to'lgan bo'lsa — kod yopildi. */
  private async missState(id: string): Promise<'ACTIVATION_INVALID' | 'ACTIVATION_LOCKED'> {
    const row = await this.prisma.schoolStaffActivationCode.findUnique({ where: { id }, select: { attempts: true } });
    return (row?.attempts ?? MAX_ACTIVATION_ATTEMPTS) >= MAX_ACTIVATION_ATTEMPTS ? 'ACTIVATION_LOCKED' : 'ACTIVATION_INVALID';
  }

  /** Urinishni band qilib bo'lmadi: kod shu orada ishlatilgan / bekor qilingan yoki urinishlar tugagan. */
  private async deadState(id: string): Promise<'ACTIVATION_USED' | 'ACTIVATION_LOCKED'> {
    const row = await this.prisma.schoolStaffActivationCode.findUnique({ where: { id }, select: { usedAt: true, revokedAt: true } });
    return !row || row.usedAt || row.revokedAt ? 'ACTIVATION_USED' : 'ACTIVATION_LOCKED';
  }
}

/**
 * Xodim bo'yicha tranzaksiya qulfi: kod berish va kod bilan ulanish bir-birini kutadi — ikkita jonli kod qolmaydi, tiklash
 * kodidan keyin eski kod bilan sessiya ochilib qolmaydi.
 */
async function lockStaffApp(tx: Prisma.TransactionClient, staffId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`staff-app:${staffId}`}, 0))`;
}

type ActivationErrorCode = 'ACTIVATION_INVALID' | 'ACTIVATION_USED' | 'ACTIVATION_EXPIRED' | 'ACTIVATION_LOCKED';

/** Ilova `code` bo'yicha xabar tanlaydi: noto'g'ri, ishlatilgan, muddati o'tgan («rahbardan yangisini so'rang»), yopilgan. */
function activationError(code: ActivationErrorCode): UnauthorizedException {
  return new UnauthorizedException({ code, message: 'Activation code rejected' });
}

/** Panel uchun aniq sabab (`errors.detail.<code>`). */
function conflictCode(code: string, message: string): HttpException {
  return new HttpException({ code, message }, HttpStatus.CONFLICT);
}

/** Direktor kodini boshqa xodim (admin yoki boshqa direktor) so'radi — panel `errors.detail.DIRECTOR_CODE_SELF_ONLY`. */
function directorCodeSelfOnly(): HttpException {
  return new HttpException({ code: 'DIRECTOR_CODE_SELF_ONLY', message: 'Only the director can issue their own app code' }, HttpStatus.FORBIDDEN);
}
