import { SCHOOL_ROLES, SchoolPermission } from './permissions';
import { isLeaderSession, LEADER_ROLES, MOBILE_LEADER_PERMISSIONS } from './leader';

describe('MOBILE_LEADER_PERMISSIONS (TZ U52)', () => {
  it.each(LEADER_ROLES)('%s phone set is a subset of the web role (never more than the panel)', (role) => {
    const web = new Set<SchoolPermission>(SCHOOL_ROLES[role].permissions);
    expect(MOBILE_LEADER_PERMISSIONS[role].filter((p) => !web.has(p))).toEqual([]);
  });

  it('admin: no payment approval, staff creation or settings; director: no attendance marking', () => {
    expect(MOBILE_LEADER_PERMISSIONS.ADMIN).not.toContain('payments.manage');
    expect(MOBILE_LEADER_PERMISSIONS.ADMIN).not.toContain('staff.manage');
    expect(MOBILE_LEADER_PERMISSIONS.ADMIN).toContain('attendance.mark');
    expect(MOBILE_LEADER_PERMISSIONS.DIRECTOR).toContain('payments.manage');
    expect(MOBILE_LEADER_PERMISSIONS.DIRECTOR).not.toContain('attendance.mark');
  });

  it.each(LEADER_ROLES)('%s phone set never includes panel-only or teacher-mode areas', (role) => {
    const panelOnly = (p: string) => /^(settings|care|assessments|development|teaching|timetable|demo|learning)\./.test(p);
    expect(MOBILE_LEADER_PERMISSIONS[role].filter(panelOnly)).toEqual([]);
  });
});

describe('leader session facts (no app 2FA, owner decision 2026-12-11)', () => {
  it('any MOBILE session of a director or admin is a leader session — no 2FA marker needed', () => {
    expect(isLeaderSession({ role: 'DIRECTOR', channel: 'MOBILE' })).toBe(true);
    expect(isLeaderSession({ role: 'ADMIN', channel: 'MOBILE' })).toBe(true);
  });

  it('never for other roles or for the web panel', () => {
    for (const role of ['TEACHER', 'HOMEROOM', 'PSYCHOLOGIST', 'DUTY', 'ACCOUNTANT'] as const) {
      expect(isLeaderSession({ role, channel: 'MOBILE' })).toBe(false);
    }
    expect(isLeaderSession({ role: 'DIRECTOR', channel: 'WEB' })).toBe(false);
    expect(isLeaderSession({ role: 'ADMIN', channel: 'WEB' })).toBe(false);
  });
});
