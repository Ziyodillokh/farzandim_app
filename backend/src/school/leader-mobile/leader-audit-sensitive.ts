// Rahbar telefoni «Audit jurnali» (TZ U61, dizayn D18) — «Sezgir» filtri: yuqori xavfli amallar serverda aniq
// (bo'lim, amal) juftliklari bilan sanab chiqilgan (nomlar — `SchoolAuditService.write` chaqiruvlaridagi haqiqiy amallar).
// Ba'zi amal faqat belgili ko'rinishida sezgir: e'lon — «Shoshilinch» (`params.urgent = 1`), xodim tahriri — roli
// o'zgarganda (`params.variant = 'role'`). 2FA yozuvlari (AUTH) ro'yxatda bor, lekin rahbar telefonida AUTH bo'limi
// umuman ko'rsatilmaydi («Ustoz kafolati», `LeaderReportsService.auditLog` doirasi).

import { Prisma } from '@prisma/client';
import type { AuditModule } from '../common/school-audit.service';

export interface SensitiveAuditRule {
  module: AuditModule;
  action: string;
  /** Faqat shu parametr qiymatida sezgir. */
  param?: { key: string; equals: string | number };
}

const URGENT = { key: 'urgent', equals: 1 } as const;

export const SENSITIVE_AUDIT_RULES: readonly SensitiveAuditRule[] = [
  // Karta bloki (o'quvchi va xodim kartasi).
  { module: 'STUDENTS', action: 'card.block' },
  { module: 'STUDENTS', action: 'card.unblock' },
  { module: 'STAFF', action: 'staffCard.block' },
  { module: 'STAFF', action: 'staffCard.unblock' },
  // Favqulodda rejim (ota-onalarga xabar yetmagani ham; yetgani — «Shoshilinch» e'lon sifatida pastda) va School Mode
  // istisnosi (o'quvchiga cheklovsiz ruxsat va uni bekor qilish).
  { module: 'SCHOOL_MODE', action: 'emergency.on' },
  { module: 'SCHOOL_MODE', action: 'emergency.off' },
  { module: 'SCHOOL_MODE', action: 'emergency.parentMessage' },
  { module: 'SCHOOL_MODE', action: 'exception.create' },
  { module: 'SCHOOL_MODE', action: 'exception.revoke' },
  // Xodim kirishi: to'xtatish / qayta yoqish, telefonni uzish, ilova kodi, panel hisobi, rol.
  { module: 'STAFF', action: 'staff.deactivate' },
  { module: 'STAFF', action: 'staff.activate' },
  { module: 'STAFF', action: 'staff.mobileRevoke' },
  { module: 'STAFF', action: 'staff.appCode' },
  { module: 'STAFF', action: 'staff.accountCreate' },
  { module: 'STAFF', action: 'staff.accountReset' },
  { module: 'STAFF', action: 'staff.accountRemove' },
  { module: 'STAFF', action: 'staff.update', param: { key: 'variant', equals: 'role' } },
  // «Shoshilinch» e'lon (ota-onalarga va xodimlarga).
  { module: 'MESSAGES', action: 'announcement.send', param: URGENT },
  { module: 'MESSAGES', action: 'announcement.schedule', param: URGENT },
  { module: 'MESSAGES', action: 'announcement.staff', param: URGENT },
  // To'lov cheki: javob va yopish.
  { module: 'PAYMENTS', action: 'verification.answer' },
  { module: 'PAYMENTS', action: 'verification.close' },
  // Sozlamalar: maktab, hudud, davomat, xabar siyosati, «Parvoz Ustoz», School Mode siyosati va ruxsatli ilovalar.
  { module: 'SETTINGS', action: 'school.update' },
  { module: 'SETTINGS', action: 'school.zone' },
  { module: 'SETTINGS', action: 'school.zoneRemove' },
  { module: 'SETTINGS', action: 'attendance.settings' },
  { module: 'SETTINGS', action: 'notifyPolicy.update' },
  { module: 'SETTINGS', action: 'school.ustozEnable' },
  { module: 'SETTINGS', action: 'school.ustozDisable' },
  { module: 'SCHOOL_MODE', action: 'policy.update' },
  { module: 'SCHOOL_MODE', action: 'policy.appAdd' },
  { module: 'SCHOOL_MODE', action: 'policy.appRemove' },
  // 2FA (AUTH — rahbar telefonida ko'rinmaydi).
  { module: 'AUTH', action: 'auth.totpEnable' },
  { module: 'AUTH', action: 'auth.totpDisable' },
];

/** «Sezgir» filtri — Prisma sharti (boshqa filtrlar va ko'rinish cheklovi bilan AND). */
export function sensitiveAuditWhere(): Prisma.SchoolAuditLogWhereInput {
  return {
    OR: SENSITIVE_AUDIT_RULES.map((rule) => ({
      module: rule.module,
      action: rule.action,
      ...(rule.param && { params: { path: [rule.param.key], equals: rule.param.equals } }),
    })),
  };
}
