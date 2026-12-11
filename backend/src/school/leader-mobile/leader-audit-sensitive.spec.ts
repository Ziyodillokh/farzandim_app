import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { SENSITIVE_AUDIT_RULES, sensitiveAuditWhere } from './leader-audit-sensitive';

/** `src/` dagi spec bo'lmagan `.ts` fayllar matni. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return name.endsWith('.ts') && !name.endsWith('.spec.ts') ? [readFileSync(path, 'utf8')] : [];
  });
}

const key = (r: { module: string; action: string; param?: { key: string; equals: string | number } }) =>
  `${r.module} ${r.action}${r.param ? ` [${r.param.key}=${r.param.equals}]` : ''}`;

describe('«Sezgir» audit amallari (TZ U61, D18)', () => {
  it("ro'yxat — aniq: karta bloki, favqulodda va istisno, xodim kirishi va roli, shoshilinch e'lon, chek javobi, sozlamalar, 2FA", () => {
    expect(SENSITIVE_AUDIT_RULES.map(key)).toEqual([
      'STUDENTS card.block',
      'STUDENTS card.unblock',
      'STAFF staffCard.block',
      'STAFF staffCard.unblock',
      'SCHOOL_MODE emergency.on',
      'SCHOOL_MODE emergency.off',
      'SCHOOL_MODE emergency.parentMessage',
      'SCHOOL_MODE exception.create',
      'SCHOOL_MODE exception.revoke',
      'STAFF staff.deactivate',
      'STAFF staff.activate',
      'STAFF staff.mobileRevoke',
      'STAFF staff.appCode',
      'STAFF staff.accountCreate',
      'STAFF staff.accountReset',
      'STAFF staff.accountRemove',
      'STAFF staff.update [variant=role]',
      'MESSAGES announcement.send [urgent=1]',
      'MESSAGES announcement.schedule [urgent=1]',
      'MESSAGES announcement.staff [urgent=1]',
      'PAYMENTS verification.answer',
      'PAYMENTS verification.close',
      'SETTINGS school.update',
      'SETTINGS school.zone',
      'SETTINGS school.zoneRemove',
      'SETTINGS attendance.settings',
      'SETTINGS notifyPolicy.update',
      'SETTINGS school.ustozEnable',
      'SETTINGS school.ustozDisable',
      'SCHOOL_MODE policy.update',
      'SCHOOL_MODE policy.appAdd',
      'SCHOOL_MODE policy.appRemove',
      'AUTH auth.totpEnable',
      'AUTH auth.totpDisable',
    ]);
    expect(new Set(SENSITIVE_AUDIT_RULES.map(key)).size).toBe(SENSITIVE_AUDIT_RULES.length);
  });

  it("oddiy amallar sezgir emas: davomat, oddiy e'lon, oddiy xodim tahriri, logo", () => {
    const plain = new Set(SENSITIVE_AUDIT_RULES.filter((r) => !r.param).map((r) => r.action));
    for (const action of ['attendance.mark', 'attendance.correct', 'announcement.send', 'announcement.staff', 'staff.update', 'school.logo', 'school.publicPage', 'auth.login']) {
      expect(`${action} ${plain.has(action)}`).toBe(`${action} false`);
    }
  });

  it('har bir amal kodda haqiqatan yoziladi (nom o\'zgarsa — test yiqiladi)', () => {
    const files = sources(join(__dirname, '..', '..'));
    for (const rule of SENSITIVE_AUDIT_RULES) {
      const writer = files.some((text) => text.includes(`'${rule.action}'`) && text.includes(`'${rule.module}'`));
      expect(`${key(rule)} ${writer}`).toBe(`${key(rule)} true`);
    }
  });

  it("Prisma sharti: har qoida — bo'lim + amal (+ JSON parametr yo'li)", () => {
    const where = sensitiveAuditWhere();
    expect(where.OR).toHaveLength(SENSITIVE_AUDIT_RULES.length);
    expect(where.OR).toContainEqual({ module: 'STUDENTS', action: 'card.block' });
    expect(where.OR).toContainEqual({ module: 'MESSAGES', action: 'announcement.send', params: { path: ['urgent'], equals: 1 } });
    expect(where.OR).toContainEqual({ module: 'STAFF', action: 'staff.update', params: { path: ['variant'], equals: 'role' } });
  });
});
