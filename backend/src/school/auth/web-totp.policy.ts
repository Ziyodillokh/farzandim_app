// Panel (WEB) 2FA siyosati.
// 2026-12-14 (egasi qarori): pilot uchun panel 2FA VAQTINCHA O'CHIQ — sukut bo'yicha o'chiq, hamma (direktor ham) faqat
// maktab kodi + login + parol bilan kiradi. Qayta yoqish: muhitda `SCHOOL_WEB_TOTP_REQUIRED=true`. O'chiq paytda:
//   * majburiy 2FA yoqish ekrani yo'q (`setupRequired` — false);
//   * kirishda kod so'ralmaydi — 2FA ni avval yoqqanlarniki ham (`loginNeedsCode`); sirlar bazada saqlanadi, siyosat
//     qayta yoqilsa ular avvalgidek kod bilan kiradi;
//   * `/me.totpAvailable` — false, panel profildagi 2FA bo'limini yashiradi.
// Yoqilganda (Q13, 2026-12-09): direktor, admin va zavuch uchun 2FA majburiy — yoqilmaguncha faqat `/me`, parol va 2FA
// yoqish yo'llari ishlaydi (`@AllowTotpSetup`); qolgani — 403 TOTP_SETUP_REQUIRED. Demo do'kon tekshiruvchisi — ozod.
// Telefonga tegmaydi: ilovada 2FA umuman yo'q (egasi qarori 2026-12-11).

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

  /** Panel 2FA ishlaydi — faqat muhitda aniq `true` bo'lsa (2026-12-14 dan sukut — o'chiq). */
  enabled(): boolean {
    return this.config.get('SCHOOL_WEB_TOTP_REQUIRED', { infer: true }) === 'true';
  }

  /** Panelga kirishda TOTP kodi so'raladi: siyosat yoqilgan va xodim 2FA ni yoqqan. */
  loginNeedsCode(facts: Pick<TotpFacts, 'totpEnabled'>): boolean {
    return this.enabled() && facts.totpEnabled;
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
