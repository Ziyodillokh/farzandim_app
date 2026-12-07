import { SCHOOL_ROLES, SchoolPermission } from './permissions';
import { isLeaderSession, LEADER_ROLES, MOBILE_LEADER_PERMISSIONS, needsLeaderReconnect } from './leader';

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

describe('leader session facts', () => {
  const at = new Date('2026-12-09T08:00:00Z');

  it('needs a leader role, a MOBILE session and 2FA — or a demo reviewer', () => {
    expect(isLeaderSession({ role: 'DIRECTOR', channel: 'MOBILE', mfaAt: at, reviewer: false })).toBe(true);
    expect(isLeaderSession({ role: 'ADMIN', channel: 'MOBILE', mfaAt: null, reviewer: true })).toBe(true);
    expect(isLeaderSession({ role: 'ADMIN', channel: 'MOBILE', mfaAt: null, reviewer: false })).toBe(false);
    expect(isLeaderSession({ role: 'HOMEROOM', channel: 'MOBILE', mfaAt: at, reviewer: false })).toBe(false);
    expect(isLeaderSession({ role: 'DIRECTOR', channel: 'WEB', mfaAt: at, reviewer: false })).toBe(false);
  });

  it('asks to reconnect only a 2FA-less phone of a leader', () => {
    expect(needsLeaderReconnect({ role: 'ADMIN', channel: 'MOBILE', mfaAt: null, reviewer: false })).toBe(true);
    expect(needsLeaderReconnect({ role: 'ADMIN', channel: 'MOBILE', mfaAt: at, reviewer: false })).toBe(false);
    expect(needsLeaderReconnect({ role: 'ADMIN', channel: 'MOBILE', mfaAt: null, reviewer: true })).toBe(false);
    expect(needsLeaderReconnect({ role: 'TEACHER', channel: 'MOBILE', mfaAt: null, reviewer: false })).toBe(false);
    expect(needsLeaderReconnect({ role: 'DIRECTOR', channel: 'WEB', mfaAt: null, reviewer: false })).toBe(false);
  });
});
