// Maktab paneli himoyasi: access JWT → sessiya (bekor qilinmagan) → faol
// xodim (tokenVersion mos) → faol maktab → mobil sessiya faqat `@MobileAllowed()` yo'llarga (rahbar yo'llari — faqat rahbar
// sessiyasiga, TZ U52) → `@SchoolPermissions(...)`. Natija — `request.schoolActor`.

import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../common/database/prisma.service';
import { forbidden } from '../common/school-errors';
import { isStoreReviewer } from '../demo/demo-reviewer';
import { isLeaderSession } from './leader';
import {
  MobileRouteKind,
  SCHOOL_MOBILE_ALLOWED_KEY,
  SCHOOL_PERMISSIONS_KEY,
  SCHOOL_ROLES,
  SCHOOL_TEMP_PASSWORD_OK_KEY,
  SCHOOL_TOTP_SETUP_OK_KEY,
  SchoolPermission,
} from './permissions';
import { appDisabled } from '../mobile/mobile-errors';
import { APP_VERSION_HEADER, MobileVersionPolicy } from '../mobile/mobile-version.policy';
import { actorCan, mobileDenial, SchoolActor } from './school-actor';
import { SchoolTokensService } from './school-tokens.service';
import { scopeOf, staffScopeSelect } from './staff-scope';
import { WebTotpPolicy } from './web-totp.policy';

@Injectable()
export class SchoolAuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: SchoolTokensService,
    private readonly reflector: Reflector,
    private readonly versions: MobileVersionPolicy,
    private readonly webTotp: WebTotpPolicy,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      ip?: string;
      schoolActor?: SchoolActor;
    }>();
    const header = request.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw unauthorized();
    const payload = this.tokens.verifyAccess(token);

    const session = await this.prisma.schoolStaffSession.findUnique({
      where: { id: payload.sid },
      select: {
        revokedAt: true,
        expiresAt: true,
        channel: true,
        devicePlatform: true,
        mfaAt: true,
        staff: {
          select: {
            id: true,
            schoolId: true,
            fullName: true,
            role: true,
            active: true,
            mustChangePassword: true,
            totpEnabled: true,
            tokenVersion: true,
            ...staffScopeSelect(),
            storeReviewer: true,
            school: { select: { status: true, ustozEnabled: true, isDemo: true } },
          },
        },
      },
    });
    const staff = session?.staff;
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt < new Date() ||
      !staff ||
      staff.id !== payload.sub ||
      staff.schoolId !== payload.sch ||
      !staff.active ||
      staff.tokenVersion !== payload.tv ||
      staff.school.status !== 'ACTIVE'
    ) {
      throw unauthorized();
    }

    const mobile = session.channel === 'MOBILE';
    const actor: SchoolActor = {
      staffId: staff.id,
      schoolId: staff.schoolId,
      sessionId: payload.sid,
      name: staff.fullName,
      role: staff.role,
      // Telefonda hech kim butun maktab doirasida emas — huquq vakolatdan (TZ U07, `actorCan`).
      scope: mobile ? 'OWN_CLASS' : SCHOOL_ROLES[staff.role].scope,
      ...scopeOf(staff),
      ip: request.ip,
      channel: session.channel,
      leader: isLeaderSession({ role: staff.role, channel: session.channel, mfaAt: session.mfaAt, reviewer: isStoreReviewer(staff) }),
    };
    request.schoolActor = actor;

    // Mobil ilova — faqat oq ro'yxatdagi yo'llar (TZ P06): panel yo'llari telefonga tasodifan ochilib qolmaydi.
    if (mobile) {
      const kind = this.reflector.getAllAndOverride<MobileRouteKind | undefined>(SCHOOL_MOBILE_ALLOWED_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
      if (!kind) throw new ForbiddenException({ code: 'MOBILE_NOT_ALLOWED', message: 'Not available in the mobile app' });
      // Rahbar yo'li (TZ U52): ilovada tugma yashirilgan bo'lsa ham server har so'rovda tekshiradi.
      if (kind === 'leader' && !actor.leader) throw new ForbiddenException({ code: 'MOBILE_LEADER_ONLY', message: 'Leader mode only' });
      // Rol keyin psixologga o'zgargan bo'lsa ham — uning ishi faqat panelda (vakolat yo'qligi esa `/me` ga to'sqinlik qilmaydi).
      if (mobileDenial(staff.role, actor) === 'MOBILE_PANEL_ONLY') {
        throw new ForbiddenException({ code: 'MOBILE_PANEL_ONLY', message: 'Use the school panel' });
      }
      // TZ U09: maktab bo'yicha o'chirish kaliti va eng kichik versiya.
      if (!staff.school.ustozEnabled) throw appDisabled();
      await this.versions.assertSupported(session.devicePlatform, request.headers[APP_VERSION_HEADER]);
    }

    // Vaqtinchalik parol: almashtirilguncha faqat `/me` va parol almashtirish. Telefon ulanish kodi bilan ulanadi va
    // panel parolini ishlatmaydi (zaxira kirish esa vaqtinchalik parol bilan sessiya bermaydi), shuning uchun MOBILE
    // sessiyaga bu to'siq tegmaydi; admin parolni tiklasa — barcha sessiyalar baribir yopiladi.
    const tempOk = this.reflector.getAllAndOverride<boolean | undefined>(SCHOOL_TEMP_PASSWORD_OK_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (staff.mustChangePassword && !tempOk && !mobile) {
      throw new ForbiddenException({ code: 'PASSWORD_CHANGE_REQUIRED', message: 'Password change required' });
    }

    // Q13: panelda direktor / admin — 2FA yoqilmaguncha faqat `/me`, parol va 2FA yoqish (`@AllowTotpSetup`).
    const totpSetupOk = this.reflector.getAllAndOverride<boolean | undefined>(SCHOOL_TOTP_SETUP_OK_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const totpFacts = { role: staff.role, totpEnabled: staff.totpEnabled, reviewer: isStoreReviewer(staff) };
    if (!totpSetupOk && this.webTotp.setupRequired(totpFacts, session.channel)) {
      throw new ForbiddenException({ code: 'TOTP_SETUP_REQUIRED', message: 'Enable two-factor authentication' });
    }

    const required = this.reflector.getAllAndOverride<SchoolPermission[] | undefined>(
      SCHOOL_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (required && required.length > 0 && !required.some((p) => actorCan(actor, p))) {
      throw forbidden(required.join('|'));
    }
    return true;
  }
}

function unauthorized(): UnauthorizedException {
  return new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Unauthorized' });
}
