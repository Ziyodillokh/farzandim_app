// Q13 (egasi qarori 2026-12-09): panelda (WEB) direktor va admin (2026-12-13 dan zavuch ham — u ham rahbar) uchun 2FA majburiy. 2FA yoqilmaguncha sessiya ochiladi,
// lekin faqat `/me`, parol almashtirish va 2FA yoqish yo'llari ishlaydi (`@AllowTotpSetup`); qolgani — 403
// TOTP_SETUP_REQUIRED. Telefonga tegmaydi: ilovada 2FA umuman yo'q (egasi qarori 2026-12-11), rahbar telefonga faqat shu
// panelda (2FA bilan) olingan bir martalik kod bilan ulanadi — ishonch zanjiri shu yerdan o'tadi (TZ U52). Demo do'kon
// tekshiruvchisi — ozod. Muhitda `SCHOOL_WEB_TOTP_REQUIRED=false` bilan o'chiriladi (sukut — yoqilgan; e2e muhitida o'chiq).

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchoolSessionChannel, SchoolStaffRole } from '@prisma/client';
import { EnvConfig } from '../../common/config/env.schema';

export const WEB_TOTP_REQUIRED_ROLES: readonly SchoolStaffRole[] = ['DIRECTOR', 'ADMIN', 'ACADEMIC_DEPUTY'];

export interface TotpFacts {
  role: SchoolStaffRole;
  totpEnabled: boolean;
  /** Demo maktabdagi do'kon tekshiruvchisi (`isStoreReviewer`). */
  reviewer: boolean;
}

@Injectable()
export class WebTotpPolicy {
  constructor(private readonly config: ConfigService<EnvConfig, true>) {}

  /** Siyosat yoqilgan (sukut bo'yicha — ha). */
  enabled(): boolean {
    return this.config.get('SCHOOL_WEB_TOTP_REQUIRED', { infer: true }) !== 'false';
  }

  /** Shu rolda 2FA majburiy (yoqilganini o'chirib bo'lmaydi). */
  roleRequires(facts: Pick<TotpFacts, 'role' | 'reviewer'>): boolean {
    return this.enabled() && WEB_TOTP_REQUIRED_ROLES.includes(facts.role) && !facts.reviewer;
  }

  /** Panel sessiyasi 2FA yoqilmaguncha to'siqda. */
  setupRequired(facts: TotpFacts, channel: SchoolSessionChannel | undefined): boolean {
    return channel !== 'MOBILE' && !facts.totpEnabled && this.roleRequires(facts);
  }
}
