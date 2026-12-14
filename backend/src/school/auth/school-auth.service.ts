// ─────────────────────────────────────────────────────────────────────
// Maktab paneli kirishi: maktab kodi + login + parol (+ TOTP), sessiyalar
// (refresh rotatsiyasi, o'g'irlangan token qayta ishlatilsa sessiya yopiladi;
// bir vaqtdagi parallel refresh uchun qisqa imtiyoz oynasi), hisobni
// vaqtincha bloklash, parol almashtirish, 2FA.
// ─────────────────────────────────────────────────────────────────────

import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { SchoolSessionChannel, SchoolStaff, SchoolStaffSession } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as speakeasy from 'speakeasy';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { SchoolAuditService } from '../common/school-audit.service';
import { conflict, invalid } from '../common/school-errors';
import { msg, parseOrThrow } from '../common/school-zod';
import { isStoreReviewer } from '../demo/demo-reviewer';
import { isLeaderSession } from './leader';
import { SCHOOL_ROLES } from './permissions';
import { actorCan, SchoolActor } from './school-actor';
import { loginSchema, SchoolCredentialsService, STAFF_BCRYPT_ROUNDS } from './school-credentials.service';
import { scopeOf, staffClassesOf, staffClassesSelect, StaffClassView, staffScopeSelect } from './staff-scope';
import { SchoolTotpService } from './school-totp.service';
import { WebTotpPolicy } from './web-totp.policy';
import { StaffPushService } from '../mobile/staff-push.service';
import {
  SCHOOL_ACCESS_TTL_SECONDS,
  SCHOOL_REFRESH_TTL_MS,
  SchoolTokensService,
} from './school-tokens.service';

export const MIN_PASSWORD_LENGTH = 10;
/**
 * Aylantirilgan (oldingi) refresh sir shu muddat ichida qabul qilinadi:
 * ikki tab yoki takroriy effekt bir vaqtda refresh qilsa, yutqazgani
 * o'g'irlik deb hisoblanmaydi — u faqat access token oladi (cookie'siz).
 */
export const REFRESH_GRACE_MS = 30_000;

const passwordChangeSchema = z
  .object({
    current: z.string().min(1, msg.required),
    next: z.string().min(MIN_PASSWORD_LENGTH, msg.tooShort).max(200, msg.tooLong),
  })
  .refine((v) => v.current !== v.next, { path: ['next'], message: msg.required });

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
  /** «Parvoz Ustoz»: `X-App-Version` sarlavhasi (eski ilova — 426 UPDATE_REQUIRED). */
  appVersion?: string;
}

export interface SchoolMe {
  staff: {
    id: string;
    fullName: string;
    role: SchoolStaff['role'];
    position: string;
    phone: string;
    email: string;
    username: string | null;
    photo: string | null;
    portrait: string | null;
  };
  school: { id: string; code: string; name: string; shortName: string; logo: string | null };
  scope: 'SCHOOL' | 'OWN_CLASS';
  classIds: string[];
  /** Sinf doirasidagi rol: rahbarlik ∪ faol dars yuklamasi sinflari (shapka va fanlar bilan); butun maktab roli — `[]`. */
  classes: StaffClassView[];
  permissions: string[];
  mustChangePassword: boolean;
  totpEnabled: boolean;
  /** Panel 2FA siyosati yoqilgan (`WebTotpPolicy`); false — panel 2FA bo'limini ko'rsatmaydi (2026-12-14 dan sukut). */
  totpAvailable: boolean;
  /** Q13: panelda direktor / admin 2FA ni yoqmaguncha faqat 2FA yoqish ekrani (boshqa so'rovlar — 403 TOTP_SETUP_REQUIRED). */
  totpSetupRequired: boolean;
  /**
   * Faqat telefonda (TZ U52): ilova ochadigan qobiqlar — `TEACHER` (dars yuklamasi yoki rahbarlik bor), `LEADER` (rahbar
   * sessiyasi). Ikkalasi bo'lsa — rejim almashtirgich. Vakolat o'zgarsa keyingi `/me` da yangilanadi.
   */
  shells?: MobileShell[];
}

export type MobileShell = 'TEACHER' | 'LEADER';

export interface IssuedSession {
  accessToken: string;
  expiresIn: number;
  /** Cookie qiymati: `<sessiyaId>.<sir>` (imtiyoz yo'lida yo'q — cookie o'zgarmaydi). */
  refreshToken?: string;
  me: SchoolMe;
}

@Injectable()
export class SchoolAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: SchoolTokensService,
    private readonly audit: SchoolAuditService,
    private readonly totp: SchoolTotpService,
    private readonly credentials: SchoolCredentialsService,
    private readonly push: StaffPushService,
    private readonly webTotp: WebTotpPolicy,
  ) {}

  async login(input: unknown, meta: SessionMeta): Promise<IssuedSession> {
    const data = parseOrThrow(loginSchema, input);
    const staff = await this.credentials.verifyPassword(data);
    if (this.webTotp.loginNeedsCode(staff)) await this.credentials.verifyTotp(staff, data.totp);
    await this.credentials.recordSuccess(staff.id);
    const issued = await this.issue(staff.id, meta);
    await this.audit.write(await this.auditActor(staff.id, meta, ''), {
      module: 'AUTH',
      action: 'auth.login',
      summary: 'Panelga kirdi',
    });
    return issued;
  }

  /**
   * Refresh rotatsiyasi. Oldingi sir faqat imtiyoz oynasida (parallel so'rov)
   * qabul qilinadi; undan keyin yoki eskiroq sir — o'g'irlik: sessiya yopiladi.
   */
  async refresh(cookie: string | undefined, meta: SessionMeta): Promise<IssuedSession> {
    const [sessionId, secret] = (cookie ?? '').split('.');
    if (!sessionId || !secret) throw sessionExpired();
    const session = await this.liveSession(sessionId);
    // Mobil sessiya faqat qurilma imzosi bilan yangilanadi (TZ U03) — cookie yo'li uni chetlab o'tolmaydi.
    if (!session || session.channel !== 'WEB') throw sessionExpired();
    if (!this.tokens.matches(secret, session.tokenHash)) return this.refreshInGrace(session, secret);
    await this.assertStaffActive(session.staffId);

    const next = this.tokens.newRefreshSecret();
    const now = new Date();
    // Shartli yangilash: parallel refresh'dan faqat bittasi aylantiradi.
    const rotated = await this.prisma.schoolStaffSession.updateMany({
      where: { id: sessionId, tokenHash: session.tokenHash, revokedAt: null },
      data: {
        tokenHash: next.hash,
        previousTokenHash: session.tokenHash,
        rotatedAt: now,
        lastUsedAt: now,
        expiresAt: new Date(now.getTime() + SCHOOL_REFRESH_TTL_MS),
        ip: meta.ip ?? session.ip,
        userAgent: meta.userAgent?.slice(0, 300) ?? session.userAgent,
      },
    });
    if (rotated.count === 1) return this.tokensFor(session.staffId, sessionId, next.secret);

    // Parallel so'rov bizdan oldin aylantirdi — endi bizning sir "oldingi".
    const latest = await this.liveSession(sessionId);
    if (!latest) throw sessionExpired();
    return this.refreshInGrace(latest, secret);
  }

  async logout(cookie: string | undefined, actor?: SchoolActor): Promise<void> {
    const sessionId = actor?.sessionId ?? (cookie ?? '').split('.')[0];
    if (!sessionId) return;
    await this.prisma.schoolStaffSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(actor: SchoolActor): Promise<SchoolMe> {
    return this.meOf(actor.staffId, actor.channel, actor.sessionId);
  }

  /** Parol almashtirish — boshqa barcha sessiyalar yopiladi. */
  async changePassword(actor: SchoolActor, input: unknown): Promise<void> {
    const data = parseOrThrow(passwordChangeSchema, input);
    const staff = await this.prisma.schoolStaff.findUniqueOrThrow({ where: { id: actor.staffId } });
    if (!staff.passwordHash || !(await bcrypt.compare(data.current, staff.passwordHash))) {
      throw invalid('current: errors.auth.wrongPassword');
    }
    await this.prisma.$transaction([
      this.prisma.schoolStaff.update({
        where: { id: actor.staffId },
        data: {
          passwordHash: await bcrypt.hash(data.next, STAFF_BCRYPT_ROUNDS),
          mustChangePassword: false,
        },
      }),
      this.prisma.schoolStaffSession.updateMany({
        where: { staffId: actor.staffId, id: { not: actor.sessionId }, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.push.wipeRevoked(actor.staffId);
    await this.audit.write(actor, {
      module: 'AUTH',
      action: 'auth.passwordChange',
      summary: 'Parol almashtirildi',
    });
  }

  /** 2FA sozlash: yangi sir (hali yoqilmagan). */
  async setupTotp(actor: SchoolActor): Promise<{ secret: string; otpauthUrl: string }> {
    const staff = await this.prisma.schoolStaff.findUniqueOrThrow({
      where: { id: actor.staffId },
      include: { school: { select: { code: true } } },
    });
    if (staff.totpEnabled) throw conflict('totp already enabled');
    const secret = await this.totp.createSecret(staff.id);
    const otpauthUrl = speakeasy.otpauthURL({
      secret,
      encoding: 'base32',
      label: `${staff.school.code}:${staff.username ?? staff.id}`,
      issuer: 'Parvoz School',
    });
    return { secret, otpauthUrl };
  }

  async enableTotp(actor: SchoolActor, code: unknown): Promise<void> {
    const staff = await this.prisma.schoolStaff.findUniqueOrThrow({ where: { id: actor.staffId } });
    if (staff.totpEnabled) throw conflict('totp already enabled');
    if (typeof code !== 'string' || (await this.totp.consume(staff, code)) !== 'OK') {
      throw invalid('code: errors.auth.totpInvalid');
    }
    await this.prisma.schoolStaff.update({ where: { id: staff.id }, data: { totpEnabled: true } });
    await this.audit.write(actor, { module: 'AUTH', action: 'auth.totpEnable', summary: '2FA yoqildi' });
  }

  async disableTotp(actor: SchoolActor, password: unknown): Promise<void> {
    const staff = await this.prisma.schoolStaff.findUniqueOrThrow({
      where: { id: actor.staffId },
      include: { school: { select: { isDemo: true } } },
    });
    // Q13: direktor / admin uchun 2FA majburiy — o'zi o'chira olmaydi. Yo'qotilgan telefon: direktor — operator
    // «parolni tiklash + 2FA ni tozalash» (admin-web); admin — direktor panel hisobini olib, qayta beradi.
    if (this.webTotp.roleRequires({ role: staff.role, reviewer: isStoreReviewer(staff) })) {
      throw new ForbiddenException({ code: 'TOTP_REQUIRED', message: 'Two-factor authentication is required for this role' });
    }
    if (
      typeof password !== 'string' ||
      !staff.passwordHash ||
      !(await bcrypt.compare(password, staff.passwordHash))
    ) {
      throw invalid('password: errors.auth.wrongPassword');
    }
    // Ilovada 2FA yo'q (egasi qarori 2026-12-11), lekin 2FA ni o'chirish — xavfsizlik sozlamasi o'zgarishi (parol
    // almashtirish kabi): ehtiyot uchun telefon ham chiqariladi.
    await this.prisma.$transaction([
      this.prisma.schoolStaff.update({
        where: { id: staff.id },
        data: { totpEnabled: false, totpSecret: null, totpLastStep: null },
      }),
      this.prisma.schoolStaffSession.updateMany({
        where: { staffId: staff.id, channel: 'MOBILE', revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.push.wipeRevoked(staff.id);
    await this.audit.write(actor, { module: 'AUTH', action: 'auth.totpDisable', summary: '2FA o\'chirildi' });
  }

  // ── Ichki ──────────────────────────────────────────────────────────

  private async liveSession(id: string): Promise<SchoolStaffSession | null> {
    const session = await this.prisma.schoolStaffSession.findUnique({ where: { id } });
    return session && !session.revokedAt && session.expiresAt > new Date() ? session : null;
  }

  /** Oldingi sir imtiyoz oynasida — access token (cookie o'zgarmaydi), aks holda sessiya yopiladi. */
  private async refreshInGrace(session: SchoolStaffSession, secret: string): Promise<IssuedSession> {
    const inGrace =
      session.previousTokenHash !== null &&
      session.rotatedAt !== null &&
      Date.now() - session.rotatedAt.getTime() <= REFRESH_GRACE_MS &&
      this.tokens.matches(secret, session.previousTokenHash);
    if (!inGrace) {
      await this.prisma.schoolStaffSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw sessionExpired();
    }
    await this.assertStaffActive(session.staffId);
    return this.tokensFor(session.staffId, session.id);
  }

  private async assertStaffActive(staffId: string): Promise<void> {
    const staff = await this.prisma.schoolStaff.findUnique({
      where: { id: staffId },
      include: { school: { select: { status: true } } },
    });
    if (!staff || !staff.active || staff.school.status !== 'ACTIVE') throw sessionExpired();
  }

  private async issue(staffId: string, meta: SessionMeta): Promise<IssuedSession> {
    const staff = await this.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staffId } });
    const refresh = this.tokens.newRefreshSecret();
    const session = await this.prisma.schoolStaffSession.create({
      data: {
        schoolId: staff.schoolId,
        staffId,
        tokenHash: refresh.hash,
        ip: meta.ip,
        userAgent: meta.userAgent?.slice(0, 300),
        expiresAt: new Date(Date.now() + SCHOOL_REFRESH_TTL_MS),
      },
    });
    return this.tokensFor(staffId, session.id, refresh.secret);
  }

  /** Sessiya uchun access token va `/me` (`secret` — yangi refresh sir; yo'q bo'lsa refresh token qaytmaydi). */
  async tokensFor(staffId: string, sessionId: string, secret?: string, channel: SchoolSessionChannel = 'WEB'): Promise<IssuedSession> {
    const me = await this.meOf(staffId, channel, sessionId);
    const staff = await this.prisma.schoolStaff.findUniqueOrThrow({
      where: { id: staffId },
      select: { tokenVersion: true, schoolId: true },
    });
    return {
      accessToken: this.tokens.signAccess({
        sub: staffId,
        sch: staff.schoolId,
        sid: sessionId,
        tv: staff.tokenVersion,
      }),
      expiresIn: SCHOOL_ACCESS_TTL_SECONDS,
      refreshToken: secret ? `${sessionId}.${secret}` : undefined,
      me,
    };
  }

  /**
   * Xodim, maktab, ruxsatlar va sinf doirasi. MOBILE sessiyada (TZ U07) ruxsatlar va doira faqat vakolatdan, rahbar
   * sessiyasida (U52) — yana telefondagi rahbar to'plami (`actorCan` bilan bir xil qoida); `classes` — o'qituvchi qobig'i
   * sinflari.
   */
  private async meOf(staffId: string, channel: SchoolSessionChannel = 'WEB', sessionId = ''): Promise<SchoolMe> {
    const staff = await this.prisma.schoolStaff.findUniqueOrThrow({
      where: { id: staffId },
      include: {
        ...staffClassesSelect(),
        school: { select: { id: true, code: true, name: true, shortName: true, logo: true, isDemo: true } },
      },
    });
    const { isDemo, ...school } = staff.school;
    const role = SCHOOL_ROLES[staff.role];
    const scope = scopeOf(staff);
    const { teachingClassIds, homeroomClassIds } = scope;
    const mobile = channel === 'MOBILE';
    const ownClass = mobile || role.scope === 'OWN_CLASS';
    const leader = isLeaderSession({ role: staff.role, channel });
    const probe: SchoolActor = { staffId, schoolId: staff.schoolId, sessionId, name: staff.fullName, role: staff.role, scope: role.scope, ...scope, channel, leader };
    const teacherShell = teachingClassIds.length > 0 || homeroomClassIds.length > 0;
    return {
      staff: {
        id: staff.id,
        fullName: staff.fullName,
        role: staff.role,
        position: staff.position,
        phone: staff.phone,
        email: staff.email,
        username: staff.username,
        photo: staff.photo,
        portrait: staff.portrait,
      },
      school,
      scope: ownClass ? 'OWN_CLASS' : 'SCHOOL',
      // Panel mosligi: sinf doirasidagi rol uchun dars yuklamasi va rahbarlik sinflari birlashmasi.
      classIds: ownClass ? [...new Set([...teachingClassIds, ...homeroomClassIds])] : [],
      classes: ownClass ? staffClassesOf(staff) : [],
      permissions: role.permissions.filter((p) => actorCan(probe, p)),
      mustChangePassword: staff.mustChangePassword,
      totpEnabled: staff.totpEnabled,
      totpAvailable: this.webTotp.enabled(),
      totpSetupRequired: this.webTotp.setupRequired(
        { role: staff.role, totpEnabled: staff.totpEnabled, reviewer: isStoreReviewer({ storeReviewer: staff.storeReviewer, school: { isDemo } }) },
        channel,
      ),
      ...(mobile && { shells: [...(teacherShell ? (['TEACHER'] as const) : []), ...(leader ? (['LEADER'] as const) : [])] }),
    };
  }

  /** Kirish / sessiya amallari auditi uchun aktor (so'rov guard'idan o'tmagan yo'llarda). */
  async auditActor(staffId: string, meta: SessionMeta, sessionId: string, channel: SchoolSessionChannel = 'WEB'): Promise<SchoolActor> {
    const staff = await this.prisma.schoolStaff.findUniqueOrThrow({
      where: { id: staffId },
      select: { schoolId: true, fullName: true, role: true, ...staffScopeSelect() },
    });
    return {
      staffId,
      schoolId: staff.schoolId,
      sessionId,
      name: staff.fullName,
      role: staff.role,
      scope: channel === 'MOBILE' ? 'OWN_CLASS' : SCHOOL_ROLES[staff.role].scope,
      ...scopeOf(staff),
      ip: meta.ip,
      channel,
    };
  }
}

/** Parolni xeshlash (xodim hisobini yaratish / tiklashda). */
export function hashStaffPassword(password: string): Promise<string> {
  return bcrypt.hash(password, STAFF_BCRYPT_ROUNDS);
}

function sessionExpired(): UnauthorizedException {
  return new UnauthorizedException({ code: 'SESSION_EXPIRED', message: 'Session expired' });
}

