import { SchoolStaffRole } from '@prisma/client';
import { actorCan, allowedClassIds, isSchoolWide, mobileDenial, SchoolActor } from './school-actor';
import { SCHOOL_ROLES } from './permissions';

const A = 'class-a';
const B = 'class-b';

function actor(
  role: SchoolStaffRole,
  channel: 'WEB' | 'MOBILE',
  bindings: { teaching?: string[]; homeroom?: string[] } = {},
  leader = false,
): SchoolActor {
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
    leader,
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

  it('refuses non-leader staff without any class binding', () => {
    expect(mobileDenial('TEACHER', { teachingClassIds: [], homeroomClassIds: [] })).toBe('MOBILE_NO_ASSIGNMENT');
    expect(mobileDenial('DUTY', { teachingClassIds: [], homeroomClassIds: [] })).toBe('MOBILE_NO_ASSIGNMENT');
  });

  it.each(['DIRECTOR', 'ADMIN', 'ACADEMIC_DEPUTY'] as const)('lets an unbound %s in for leader mode (TZ U52)', (role) => {
    expect(mobileDenial(role, { teachingClassIds: [], homeroomClassIds: [] })).toBeNull();
  });

  it.each(['TEACHER', 'HOMEROOM', 'DIRECTOR', 'ADMIN'] as const)('lets a bound %s in', (role) => {
    expect(mobileDenial(role, { teachingClassIds: [B], homeroomClassIds: [] })).toBeNull();
  });
});

describe('MOBILE leader session — school-wide with the narrow phone set (TZ U52)', () => {
  it('a 2FA director without classes sees the whole school for leader permissions only', () => {
    const director = actor('DIRECTOR', 'MOBILE', {}, true);
    expect(allowedClassIds(director, 'attendance.view')).toBeNull();
    expect(isSchoolWide(director, 'payments.manage')).toBe(true);
    expect(actorCan(director, 'payments.manage')).toBe(true);
    expect(actorCan(director, 'staff.manage')).toBe(true);
    // Telefonga o'tmaydigan veb huquqlari.
    for (const p of ['settings.manage', 'care.aggregate', 'learning.assign', 'demo.reset'] as const) {
      expect(actorCan(director, p)).toBe(false);
    }
    // Dars jadvali (2026-12-13) — istalgan sinfda.
    expect(allowedClassIds(director, 'timetable.manage')).toBeNull();
    expect(allowedClassIds(director, 'teaching.manage')).toBeNull();
    // Direktor davomat belgilamaydi (rolida yo'q).
    expect(actorCan(director, 'attendance.mark')).toBe(false);
    expect(allowedClassIds(director, 'learning.assign')).toEqual([]);
  });

  it('an admin marks attendance school-wide but never approves payments or adds staff', () => {
    const admin = actor('ADMIN', 'MOBILE', {}, true);
    expect(allowedClassIds(admin, 'attendance.mark')).toBeNull();
    expect(actorCan(admin, 'payments.view')).toBe(true);
    expect(actorCan(admin, 'payments.manage')).toBe(false);
    expect(actorCan(admin, 'staff.manage')).toBe(false);
    expect(actorCan(admin, 'settings.manage')).toBe(false);
  });

  it('a zavuch edits any class timetable from the phone, sees the school, but never payments, audit or staff writes', () => {
    const zavuch = actor('ACADEMIC_DEPUTY', 'MOBILE', {}, true);
    for (const p of ['classes.view', 'timetable.manage', 'teaching.manage', 'attendance.view', 'students.view', 'reports.view'] as const) {
      expect(allowedClassIds(zavuch, p)).toBeNull();
    }
    for (const p of ['payments.view', 'audit.view', 'staff.manage', 'staff.appAccess', 'attendance.mark', 'learning.view', 'messages.sendSchool'] as const) {
      expect(actorCan(zavuch, p)).toBe(false);
    }
  });

  it('a teaching director keeps teacher-mode rights bound to the classes', () => {
    const director = actor('DIRECTOR', 'MOBILE', { teaching: [B] }, true);
    expect(allowedClassIds(director, 'learning.assign')).toEqual([B]);
    expect(allowedClassIds(director, 'attendance.view')).toBeNull();
    // Ruxsatsiz so'ralgan doira (muallif tekshiruvi, lenta) — sinf doirasida qoladi.
    expect(isSchoolWide(director)).toBe(false);
  });

  it('the leader flag gives nothing outside a MOBILE session or to a non-leader role', () => {
    const homeroom = actor('HOMEROOM', 'MOBILE', { homeroom: [A] }, true);
    expect(allowedClassIds(homeroom, 'attendance.view')).toEqual([A]);
    expect(actorCan(homeroom, 'schoolMode.view')).toBe(true);
    expect(isSchoolWide(homeroom, 'schoolMode.view')).toBe(false);
    const web = actor('ADMIN', 'WEB', {}, true);
    expect(actorCan(web, 'payments.manage')).toBe(true);
  });

  it('without 2FA a director is back to bindings (TZ U07)', () => {
    const director = actor('DIRECTOR', 'MOBILE', { teaching: [B] }, false);
    expect(allowedClassIds(director, 'attendance.view')).toEqual([B]);
    expect(actorCan(director, 'payments.view')).toBe(false);
  });
});
