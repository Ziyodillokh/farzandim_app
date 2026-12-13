import { ConfigService } from '@nestjs/config';
import { SchoolStaffRole } from '@prisma/client';
import { EnvConfig } from '../../common/config/env.schema';
import { TotpFacts, WebTotpPolicy } from './web-totp.policy';

const policyWith = (flag: 'true' | 'false' | undefined): WebTotpPolicy =>
  new WebTotpPolicy({ get: () => flag } as unknown as ConfigService<EnvConfig, true>);

const facts = (over: Partial<TotpFacts> = {}): TotpFacts => ({
  role: SchoolStaffRole.DIRECTOR,
  totpEnabled: false,
  reviewer: false,
  ...over,
});

describe('WebTotpPolicy (Q13)', () => {
  it('is on by default and when explicitly true; off only for "false"', () => {
    expect(policyWith(undefined).enabled()).toBe(true);
    expect(policyWith('true').enabled()).toBe(true);
    expect(policyWith('false').enabled()).toBe(false);
  });

  it.each([
    [SchoolStaffRole.DIRECTOR, true],
    [SchoolStaffRole.ADMIN, true],
    [SchoolStaffRole.ACADEMIC_DEPUTY, true],
    [SchoolStaffRole.TEACHER, false],
    [SchoolStaffRole.PSYCHOLOGIST, false],
  ])('roleRequires(%s) → %s', (role, expected) => {
    expect(policyWith(undefined).roleRequires({ role, reviewer: false })).toBe(expected);
  });

  it('exempts store reviewers and respects the off switch', () => {
    expect(policyWith(undefined).roleRequires({ role: SchoolStaffRole.DIRECTOR, reviewer: true })).toBe(false);
    expect(policyWith('false').roleRequires({ role: SchoolStaffRole.DIRECTOR, reviewer: false })).toBe(false);
  });

  it('requires setup on WEB (and channel-less) sessions without 2FA only', () => {
    const policy = policyWith(undefined);
    expect(policy.setupRequired(facts(), 'WEB')).toBe(true);
    expect(policy.setupRequired(facts(), undefined)).toBe(true);
    expect(policy.setupRequired(facts({ totpEnabled: true }), 'WEB')).toBe(false);
  });

  it('never gates MOBILE sessions', () => {
    expect(policyWith(undefined).setupRequired(facts(), 'MOBILE')).toBe(false);
  });
});
