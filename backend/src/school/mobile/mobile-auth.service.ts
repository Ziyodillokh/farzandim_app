// «Parvoz Ustoz» kirishi va sessiyasi (TZ U02, U03, U05, U07):
// - ilovada 2FA yo'q (egasi qarori 2026-12-11: o'qituvchilar authenticator'ni tushunmadi) — vebda TOTP yoqilgan xodim
//   ham telefonda kodsiz kiradi (`totp` yuborilsa — e'tiborsiz);
// - zaxira kirish: maktab kodi + login + parol, vaqtinchalik parol almashtirilgan bo'lishi shart. Rahbar (direktor /
//   admin) parol bilan kirmaydi — 403 LEADER_CODE_ONLY: parol yolg'iz rahbar rejimini ochmaydi va panel 2FA sini (Q13)
//   chetlab o'tmaydi, rahbar ilovani panelda olingan bir martalik kod bilan ulaydi (P12);
// - qurilma kaliti: ulanishda P-256 ochiq kalit bog'lanadi, har refresh shu kalit bilan imzolanadi (nusxalangan token
//   boshqa telefonda ishlamaydi), har imzo bir martalik nonce bilan (takror — 401 REPLAY);
// - rotatsiya tuzatmasi: javobi yo'qolgan refresh'dan keyin ilova oldingi sir bilan qayta urinsa, tizimdan chiqarilmaydi —
//   imzo egalikni isbotlaydi; parallel refresh yutqazgani esa faqat access token oladi;
// - xodimga bitta MOBILE sessiya: yangi ulanish eski telefonni chiqaradi;
// - do'kon tekshiruvchisi (TZ U05, P23: faqat demo maktabda `storeReviewer`) — bir necha telefon (egasi qarori) va, rahbar
//   rolida bo'lsa ham, parol bilan kiradi (demo maktabda panel 2FA si ham yo'q); parol, kirish limitlari va qurilma kaliti
//   oddiy qoida bo'yicha;
// - psixolog va vakolatsiz xodimga MOBILE sessiya yo'q; rahbar (direktor / admin) vakolatsiz ham ulanadi (TZ U52).
// Faollashtirish kodi bilan ulanish (U01) — P12.

import { HttpStatus, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma, SchoolStaff, SchoolStaffSession } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { TASHKENT_TZ } from '../../common/time/tashkent';
import { isUniqueViolation } from '../attendance/attendance-lookups';
import { isLeaderRole } from '../auth/leader';
import { mobileDenial } from '../auth/school-actor';
import { IssuedSession, SchoolAuthService, SessionMeta } from '../auth/school-auth.service';
import { loginSchema, SchoolCredentialsService } from '../auth/school-credentials.service';
import { SchoolTokensService } from '../auth/school-tokens.service';
import { scopeOf, staffScopeSelect } from '../auth/staff-scope';
import { SchoolAuditService } from '../common/school-audit.service';
import { invalid } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { appDisabled, leaderCodeOnly, mobileError } from './mobile-errors';
import { normalizeDevicePublicKey, refreshSigningInput, verifyDeviceSignature } from './mobile-device-key';
import { REFRESH_CLOCK_SKEW_MS, REFRESH_NONCE_RETENTION_MS, schoolYearEnd, sessionIdOf, slidingExpiry } from './mobile-session-policy';
import { MobileVersionPolicy } from './mobile-version.policy';
import { StaffPushService } from './staff-push.service';
import { isStoreReviewer, reviewerFlagsSelect } from '../demo/demo-reviewer';

export const deviceSchema = z.object({
  publicKey: z.string().min(1).max(400),
  platform: z.enum(['ANDROID', 'IOS']),
  name: z.string().trim().min(1).max(80),
  appVersion: z.string().trim().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}(\+\d{1,6})?$/),
});
export type MobileDevice = z.infer<typeof deviceSchema>;

const mobileLoginSchema = loginSchema.extend({ device: deviceSchema });

const refreshSchema = z.object({
  refreshToken: z.string().min(1).max(200),
  /** Imzolangan vaqt — ms (Unix epoch). */
  timestamp: z.number().int().positive(),
  nonce: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
  signature: z.string().min(1).max(200),
});

/** Ilovaga: access token, refresh token (javob yo'qolsa — oldingisi bilan qayta urinish mumkin) va mobil `/me`. */
export interface MobileIssued extends IssuedSession {
  sessionId: string;
}

type SecretMatch = 'CURRENT' | 'PREVIOUS' | 'UNKNOWN';

@Injectable()
export class MobileAuthService {
  private readonly logger = new Logger(MobileAuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: SchoolAuthService,
    private readonly credentials: SchoolCredentialsService,
    private readonly tokens: SchoolTokensService,
    private readonly audit: SchoolAuditService,
    private readonly push: StaffPushService,
    private readonly versions: MobileVersionPolicy,
  ) {}

  /**
   * Zaxira kirish (TZ U02): maktab kodi + login + parol, TOTP so'ralmaydi (vebda yoqilgan bo'lsa ham). Rahbar — 403
   * LEADER_CODE_ONLY (demo tekshiruvchidan tashqari); vaqtinchalik parol — sessiya yo'q. Rahbar tekshiruvi parol to'g'ri
   * chiqqandan keyin: noto'g'ri parolda javob oddiy INVALID_CREDENTIALS, login roli oshkor bo'lmaydi.
   */
  async login(input: unknown, meta: SessionMeta): Promise<MobileIssued> {
    const data = parseOrThrow(mobileLoginSchema, input);
    await this.versions.assertSupported(data.device.platform, data.device.appVersion);
    const publicKey = normalizeDevicePublicKey(data.device.publicKey);
    if (!publicKey) throw invalid('device.publicKey: errors.mobile.deviceKey');

    const staff = await this.credentials.verifyPassword(data);
    if (isLeaderRole(staff.role) && !(await this.isReviewer(this.prisma, staff.id))) throw leaderCodeOnly();
    if (staff.mustChangePassword) throw mobileError(HttpStatus.FORBIDDEN, 'PASSWORD_CHANGE_REQUIRED', 'Change the temporary password in the school panel');
    await this.assertEligible(staff.id);
    await this.credentials.recordSuccess(staff.id);

    const issued = await this.openSession(staff, publicKey, data.device, meta);
    await this.audit.write(await this.auth.auditActor(staff.id, meta, issued.sessionId, 'MOBILE'), {
      module: 'AUTH',
      action: 'auth.mobileLogin',
      summary: `Ilovaga ulandi: ${data.device.name}`,
      params: { device: data.device.name },
    });
    return issued;
  }

  /**
   * Imzolangan refresh (TZ U03, U05). Tekshiruv tartibi: sessiya → vaqt → imzo → nonce → sir → xodim holati; faqat
   * hammasi o'tgach sir aylantiriladi (aks holda yangi sir yo'qolib, ilova tizimdan chiqib qolardi).
   */
  async refresh(input: unknown, meta: SessionMeta): Promise<MobileIssued> {
    const data = parseOrThrow(refreshSchema, input);
    const sessionId = sessionIdOf(data.refreshToken);
    const secret = data.refreshToken.split('.')[1] ?? '';
    if (!sessionId || !secret) throw sessionRevoked();
    const now = new Date();

    const session = await this.prisma.schoolStaffSession.findUnique({ where: { id: sessionId } });
    if (!session || session.channel !== 'MOBILE' || !session.devicePublicKey || session.revokedAt) throw sessionRevoked();
    if (session.expiresAt <= now) throw new UnauthorizedException({ code: 'SESSION_EXPIRED', message: 'Session expired' });
    await this.versions.assertSupported(session.devicePlatform, meta.appVersion);
    if (Math.abs(data.timestamp - now.getTime()) > REFRESH_CLOCK_SKEW_MS) {
      throw new UnauthorizedException({ code: 'CLOCK_SKEW', message: 'Device clock is off', serverTime: now.getTime() });
    }
    const signed = refreshSigningInput(session.id, data.timestamp, data.nonce);
    if (!verifyDeviceSignature(session.devicePublicKey, signed, data.signature)) {
      throw new UnauthorizedException({ code: 'DEVICE_SIGNATURE_INVALID', message: 'Device signature is invalid' });
    }
    await this.claimNonce(session.id, data.nonce);

    const match = this.matchSecret(session, secret);
    if (match === 'UNKNOWN') {
      // Imzo to'g'ri, lekin sir na joriy, na oldingi — sessiya buzilgan: yopiladi.
      await this.revokeSession(session.id);
      throw sessionRevoked();
    }
    await this.assertStaffUsable(session);
    return this.rotate(session, match, meta, now);
  }

  /** Nonce'lar tozalanishi — vaqt oynasidan eski yozuvlar (har soatda). */
  @Cron('0 7 * * * *', { name: 'school-mobile-nonce-purge', timeZone: TASHKENT_TZ })
  async purgeNonces(now = new Date()): Promise<number> {
    try {
      const { count } = await this.prisma.schoolMobileRefreshNonce.deleteMany({
        where: { createdAt: { lt: new Date(now.getTime() - REFRESH_NONCE_RETENTION_MS) } },
      });
      return count;
    } catch (error) {
      this.logger.error('mobile refresh nonce purge failed', error instanceof Error ? error.stack : String(error));
      return 0;
    }
  }

  // ── Ichki ──────────────────────────────────────────────────────────

  private async assertEligible(staffId: string): Promise<void> {
    const staff = await this.prisma.schoolStaff.findUniqueOrThrow({
      where: { id: staffId },
      select: { role: true, school: { select: { ustozEnabled: true } }, ...staffScopeSelect() },
    });
    if (!staff.school.ustozEnabled) throw appDisabled();
    const denial = mobileDenial(staff.role, scopeOf(staff));
    if (denial) throw mobileError(HttpStatus.FORBIDDEN, denial, denial === 'MOBILE_PANEL_ONLY' ? 'Use the school panel' : 'No class assignment');
  }

  /**
   * Xodim o'chirilgan — sessiya yopiladi (ilova tozalanadi); maktab to'xtatilgan yoki vakolat yo'q — sessiya qoladi.
   * Rahbar qilingan xodimning telefoni yopilmaydi — keyingi `/me` da rahbar qobig'i ochiladi (ilovada 2FA yo'q).
   */
  private async assertStaffUsable(session: SchoolStaffSession): Promise<void> {
    const staff = await this.prisma.schoolStaff.findUnique({
      where: { id: session.staffId },
      select: {
        active: true,
        role: true,
        school: { select: { status: true, ustozEnabled: true } },
        ...staffScopeSelect(),
      },
    });
    if (!staff || !staff.active) {
      await this.revokeSession(session.id);
      throw sessionRevoked();
    }
    if (staff.school.status !== 'ACTIVE') throw mobileError(HttpStatus.FORBIDDEN, 'SCHOOL_SUSPENDED', 'School is suspended');
    if (!staff.school.ustozEnabled) throw appDisabled();
    const denial = mobileDenial(staff.role, scopeOf(staff));
    if (denial) throw mobileError(HttpStatus.FORBIDDEN, denial, 'Mobile access is not available');
  }

  /**
   * Yangi MOBILE sessiya (zaxira kirish va ulanish kodi uchun umumiy); xodimning boshqa MOBILE sessiyalari yopiladi
   * (bitta telefon — TZ U05). Chaqiruvchi xodim holatini (faol, maktab, vakolat, rahbarga — kod yo'li) oldindan tekshiradi.
   * `within` — shu tranzaksiyaning boshida bajariladigan qadam (masalan, ulanish kodini egallash): u xato bersa, sessiya ham
   * yaratilmaydi, sessiya yaratilmasa — u ham bekor bo'ladi. `mfaAt` endi yozilmaydi (ilovada 2FA yo'q).
   */
  async openSession(
    staff: Pick<SchoolStaff, 'id' | 'schoolId'>,
    publicKey: string,
    device: MobileDevice,
    meta: SessionMeta,
    options: { within?: (tx: Prisma.TransactionClient) => Promise<void> } = {},
  ): Promise<MobileIssued> {
    const refresh = this.tokens.newRefreshSecret();
    const now = new Date();
    const absoluteExpiresAt = schoolYearEnd(now);
    const session = await this.prisma.$transaction(async (tx) => {
      if (options.within) await options.within(tx);
      // Do'kon tekshiruvchisi (TZ U05) — bir necha telefonda bir vaqtda; boshqalar — bitta telefon.
      if (!(await this.isReviewer(tx, staff.id))) {
        await tx.schoolStaffSession.updateMany({
          where: { staffId: staff.id, channel: 'MOBILE', revokedAt: null },
          data: { revokedAt: now },
        });
      }
      return tx.schoolStaffSession.create({
        data: {
          schoolId: staff.schoolId,
          staffId: staff.id,
          channel: 'MOBILE',
          tokenHash: refresh.hash,
          devicePublicKey: publicKey,
          deviceName: device.name,
          devicePlatform: device.platform,
          appVersion: device.appVersion,
          ip: meta.ip,
          userAgent: meta.userAgent?.slice(0, 300),
          absoluteExpiresAt,
          expiresAt: slidingExpiry(now, absoluteExpiresAt),
        },
      });
    });
    // Eski telefon (bitta telefon qoidasi) darhol tozalanadi.
    await this.push.wipeRevoked(staff.id);
    const issued = await this.auth.tokensFor(staff.id, session.id, refresh.secret, 'MOBILE');
    return { ...issued, sessionId: session.id };
  }

  /** Demo maktabdagi do'kon tekshiruvchisi (ikkala belgi ham: `storeReviewer` va `School.isDemo`). */
  private async isReviewer(db: Prisma.TransactionClient | PrismaService, staffId: string): Promise<boolean> {
    return isStoreReviewer(await db.schoolStaff.findUnique({ where: { id: staffId }, select: reviewerFlagsSelect }));
  }

  private matchSecret(session: SchoolStaffSession, secret: string): SecretMatch {
    if (this.tokens.matches(secret, session.tokenHash)) return 'CURRENT';
    if (session.previousTokenHash && this.tokens.matches(secret, session.previousTokenHash)) return 'PREVIOUS';
    return 'UNKNOWN';
  }

  /**
   * Sirni aylantirish. Joriy sir bilan — oldingi sir joriyga suriladi; oldingi sir bilan (javob yo'qolgan) — oldingisi
   * o'zgarmaydi, shuning uchun ilova javobni olguncha qayta urinaveradi. Parallel so'rov yutqazsa — faqat access token.
   */
  private async rotate(session: SchoolStaffSession, match: Exclude<SecretMatch, 'UNKNOWN'>, meta: SessionMeta, now: Date): Promise<MobileIssued> {
    const next = this.tokens.newRefreshSecret();
    const rotated = await this.prisma.schoolStaffSession.updateMany({
      where: { id: session.id, tokenHash: session.tokenHash, revokedAt: null },
      data: {
        tokenHash: next.hash,
        previousTokenHash: match === 'CURRENT' ? session.tokenHash : session.previousTokenHash,
        rotatedAt: now,
        lastUsedAt: now,
        expiresAt: slidingExpiry(now, session.absoluteExpiresAt ?? schoolYearEnd(now)),
        ip: meta.ip ?? session.ip,
        userAgent: meta.userAgent?.slice(0, 300) ?? session.userAgent,
      },
    });
    if (rotated.count === 0) {
      // Parallel refresh bizdan oldin aylantirdi (ilova uning sirini saqlaydi) — yoki sessiya shu orada yopildi.
      const latest = await this.prisma.schoolStaffSession.findUnique({ where: { id: session.id }, select: { revokedAt: true } });
      if (!latest || latest.revokedAt) throw sessionRevoked();
    }
    const issued = await this.auth.tokensFor(session.staffId, session.id, rotated.count === 1 ? next.secret : undefined, 'MOBILE');
    return { ...issued, sessionId: session.id };
  }

  private async claimNonce(sessionId: string, nonce: string): Promise<void> {
    try {
      await this.prisma.schoolMobileRefreshNonce.create({ data: { sessionId, nonce } });
    } catch (error) {
      if (isUniqueViolation(error)) throw new UnauthorizedException({ code: 'REPLAY', message: 'Request was already used' });
      throw error;
    }
  }

  private async revokeSession(id: string): Promise<void> {
    await this.prisma.schoolStaffSession.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}

/** Ilova bu javobda tokenlar, kesh va rasmlarni o'chiradi (TZ U06). */
function sessionRevoked(): UnauthorizedException {
  return new UnauthorizedException({ code: 'SESSION_REVOKED', message: 'Session revoked' });
}
