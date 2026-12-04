import { SchoolStaffRole } from '@prisma/client';
import { actorCan, allowedClassIds, isSchoolWide, mobileDenial, SchoolActor } from './school-actor';
import { SCHOOL_ROLES } from './permissions';

const A = 'class-a';
const B = 'class-b';

function actor(role: SchoolStaffRole, channel: 'WEB' | 'MOBILE', bindings: { teaching?: string[]; homeroom?: string[] } = {}): SchoolActor {
  return {
    staffId: 'staff-1',
    schoolId: 'school-1',
    sessionId: 'session-1',
    name: 'Xodim',
    role,
    scope: channel === 'MOBILE' ? 'OWN_CLASS' : SCHOOL_ROLES[role].scope,
    teachingClassIds: bindings.teaching ?? [],
    homeroomClassIds: bindings.homeroom ?? [],
    channel,
  };
}

describe('WEB actor — role decides (unchanged)', () => {
  it('a director is school-wide with every role permission', () => {
    const director = actor('DIRECTOR', 'WEB');
    expect(isSchoolWide(director)).toBe(true);
    expect(allowedClassIds(director, 'attendance.view')).toBeNull();
    for (const p of SCHOOL_ROLES.DIRECTOR.permissions) expect(actorCan(director, p)).toBe(true);
  });

  it('an actor without a channel is treated as WEB', () => {
    const { channel: _channel, ...noChannel } = actor('ADMIN', 'WEB');
    expect(isSchoolWide(noChannel)).toBe(true);
    expect(actorCan(noChannel, 'staff.view')).toBe(true);
  });
});

describe('MOBILE actor — rights come only from bindings (TZ U07)', () => {
  it('a director who teaches in B sees only B, with subject-teacher rights', () => {
    const director = actor('DIRECTOR', 'MOBILE', { teaching: [B] });
    expect(isSchoolWide(director)).toBe(false);
    expect(allowedClassIds(director, 'attendance.view')).toEqual([B]);
    expect(allowedClassIds(director, 'students.view')).toEqual([B]);
    expect(actorCan(director, 'staff.view')).toBe(false);
    expect(actorCan(director, 'settings.manage')).toBe(false);
    expect(actorCan(director, 'attendance.history')).toBe(false);
    expect(allowedClassIds(director, 'attendance.history')).toEqual([]);
  });

  it('a homeroom teacher keeps homeroom rights only in the own class and subject rights in taught classes', () => {
    const homeroom = actor('HOMEROOM', 'MOBILE', { homeroom: [A], teaching: [B] });
    expect(allowedClassIds(homeroom, 'attendance.mark')).toEqual([A]);
    expect(allowedClassIds(homeroom, 'attendance.view')?.sort()).toEqual([A, B]);
    expect(actorCan(homeroom, 'attendance.earlyExit')).toBe(true);
  });

  it('never grants more than the web role: a TEACHER bound as homeroom gets no homeroom-only rights', () => {
    const teacher = actor('TEACHER', 'MOBILE', { homeroom: [A] });
    expect(actorCan(teacher, 'attendance.mark')).toBe(false);
    expect(actorCan(teacher, 'attendance.view')).toBe(true);
    expect(allowedClassIds(teacher, 'attendance.view')).toEqual([A]);
  });

  it('never grants homeroom rights the HOMEROOM role does not have, even to a director who is a homeroom teacher', () => {
    const director = actor('DIRECTOR', 'MOBILE', { homeroom: [A] });
    expect(actorCan(director, 'students.manage')).toBe(false);
    expect(actorCan(director, 'payments.manage')).toBe(false);
    expect(actorCan(director, 'guardians.link')).toBe(true);
    expect(allowedClassIds(director, 'guardians.link')).toEqual([A]);
  });

  it('without bindings nothing is allowed', () => {
    const teacher = actor('TEACHER', 'MOBILE');
    for (const p of SCHOOL_ROLES.TEACHER.permissions) expect(actorCan(teacher, p)).toBe(false);
    expect(allowedClassIds(teacher, 'classes.view')).toEqual([]);
  });

  it('school-wide-only roles get nothing beyond their bindings', () => {
    const duty = actor('DUTY', 'MOBILE', { teaching: [B] });
    expect(actorCan(duty, 'attendance.kiosk')).toBe(false);
    expect(actorCan(duty, 'attendance.mark')).toBe(false);
    expect(allowedClassIds(duty, 'attendance.view')).toEqual([B]);
  });
});

describe('mobileDenial', () => {
  it('sends the psychologist to the school panel', () => {
    expect(mobileDenial('PSYCHOLOGIST', { teachingClassIds: [B], homeroomClassIds: [] })).toBe('MOBILE_PANEL_ONLY');
  });

  it('refuses staff without any class binding', () => {
    expect(mobileDenial('TEACHER', { teachingClassIds: [], homeroomClassIds: [] })).toBe('MOBILE_NO_ASSIGNMENT');
    expect(mobileDenial('DIRECTOR', { teachingClassIds: [], homeroomClassIds: [] })).toBe('MOBILE_NO_ASSIGNMENT');
  });

  it.each(['TEACHER', 'HOMEROOM', 'DIRECTOR', 'ADMIN'] as const)('lets a bound %s in', (role) => {
    expect(mobileDenial(role, { teachingClassIds: [B], homeroomClassIds: [] })).toBeNull();
  });
});
