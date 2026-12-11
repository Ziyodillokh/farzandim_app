import { beforeEach, describe, expect, it } from 'vitest';

import { type RoleKey, ServiceError } from '@/data/contracts';
import { toServiceError } from '@/data/http/client';
import { accountMenu, appCodeMenu, staffErrorKey } from '@/features/staff/account';
import { currentActor } from '../context';
import { getTables } from '../db';
import { staffService } from '../services/staff';
import { freshDb, loginAs } from './helpers';

const SELF = 'stf-director';
const row = (id: string, role: RoleKey, username: string | null = 'login') => ({ id, role, username });

describe('xodim: panel hisobi amallari (haqiqiy rejim menyusi)', () => {
  it('o\'z qatorida panel hisobi nofaol (izoh bilan), o\'chirish yo\'q — server ham 409 \'self\' qaytaradi', () => {
    expect(accountMenu(row(SELF, 'DIRECTOR'), SELF)).toEqual({ canSet: false, canRemove: false, note: 'self' });
    expect(accountMenu(row(SELF, 'DIRECTOR', null), SELF)).toEqual({ canSet: false, canRemove: false, note: 'self' });
  });

  it('boshqa xodim: hisob berish mumkin; o\'chirish — faqat hisobi bo\'lsa', () => {
    expect(accountMenu(row('stf-admin', 'ADMIN'), SELF)).toEqual({ canSet: true, canRemove: true, note: null });
    expect(accountMenu(row('stf-x', 'TEACHER', null), SELF)).toEqual({ canSet: true, canRemove: false, note: null });
  });

  it('himoyalangan rol (psixolog): hisobni operator beradi', () => {
    expect(accountMenu(row('stf-psychologist', 'PSYCHOLOGIST', null), SELF)).toMatchObject({ canSet: false, note: 'protected' });
  });

  it('sessiya yo\'q (selfId null) — hech bir qator "o\'zi" emas', () => {
    expect(accountMenu(row(SELF, 'DIRECTOR'), null)).toMatchObject({ canSet: true, note: null });
  });
});

describe('xodim: xato xabarlari', () => {
  it('409 \'username\' — band login haqida aniq xabar; boshqa 409 — umumiy', () => {
    expect(staffErrorKey(toServiceError(409, { code: 'CONFLICT', message: 'username' }))).toBe('staff.account.usernameTaken');
    expect(staffErrorKey(toServiceError(409, { code: 'CONFLICT', message: 'self' }))).toBe('staff.errors.conflict');
    expect(staffErrorKey(new ServiceError('CONFLICT', 'demo'))).toBe('staff.errors.conflict');
  });

  it('«Ilovaga ulash»: tarjimasi bor aniq sabab (psixolog, vakolat yo\'q, nofaol) — o\'sha xabar', () => {
    for (const code of ['MOBILE_PANEL_ONLY', 'MOBILE_NO_ASSIGNMENT', 'STAFF_INACTIVE']) {
      expect(staffErrorKey(toServiceError(409, { code, message: 'Mobile access is not available' }))).toBe(`errors.detail.${code}`);
    }
    expect(staffErrorKey(toServiceError(409, { code: 'SOMETHING_NEW', message: 'x' }))).toBe('staff.errors.conflict');
  });

  it('409 bo\'lmagan xatolar — umumiy xarita (errorKey)', () => {
    expect(staffErrorKey(new ServiceError('FORBIDDEN', 'staff.manage'))).toBe('errors.FORBIDDEN');
    expect(staffErrorKey(new ServiceError('VALIDATION', 'username: errors.form.invalidDate'))).toBe('errors.form.invalidDate');
    expect(staffErrorKey(new Error('boom'))).toBe('errors.UNKNOWN');
  });
});

describe('xodim: «Ilovaga ulash» — direktor kodini faqat o\'zi oladi (ilovada 2FA yo\'q)', () => {
  const app = (id: string, role: RoleKey, active = true) => ({ id, role, active });

  it('direktor qatori: o\'zi uchun — mumkin, boshqa xodimga (admin) — nofaol, izoh bilan', () => {
    expect(appCodeMenu(app(SELF, 'DIRECTOR'), SELF)).toEqual({ canIssue: true, note: null });
    expect(appCodeMenu(app(SELF, 'DIRECTOR'), 'stf-admin')).toEqual({ canIssue: false, note: 'directorSelf' });
    expect(appCodeMenu(app('stf-director-2', 'DIRECTOR'), SELF)).toEqual({ canIssue: false, note: 'directorSelf' });
    expect(appCodeMenu(app(SELF, 'DIRECTOR'), null)).toEqual({ canIssue: false, note: 'directorSelf' });
  });

  it('boshqa rollar (admin ham) — kod beriladi; faolsiz xodimga — yo\'q (izohsiz)', () => {
    for (const role of ['ADMIN', 'TEACHER', 'HOMEROOM', 'DUTY'] as const) {
      expect(appCodeMenu(app('stf-x', role), SELF)).toEqual({ canIssue: true, note: null });
    }
    expect(appCodeMenu(app('stf-x', 'TEACHER', false), SELF)).toEqual({ canIssue: false, note: null });
  });

  it('server 403 DIRECTOR_CODE_SELF_ONLY — aniq xabar', () => {
    const error = toServiceError(403, { code: 'DIRECTOR_CODE_SELF_ONLY', message: 'Only the director can issue their own app code' });
    expect(staffErrorKey(error)).toBe('errors.detail.DIRECTOR_CODE_SELF_ONLY');
  });

  describe('demo ma\'lumot qatlami ham shu qoidada', () => {
    beforeEach(() => freshDb());

    const directorId = () => {
      const director = getTables().staff.find((s) => s.role === 'DIRECTOR');
      if (!director) throw new Error('seed: direktor kerak');
      return director.id;
    };

    it('admin direktorga kod so\'rasa — 403 DIRECTOR_CODE_SELF_ONLY', async () => {
      loginAs('ADMIN');
      await expect(staffService.issueAppCode(directorId())).rejects.toMatchObject({ code: 'FORBIDDEN', detail: 'DIRECTOR_CODE_SELF_ONLY' });
    });

    it('direktor o\'zi uchun — qoida o\'tadi (demo\'da ilova yo\'q: demo-only)', async () => {
      loginAs('DIRECTOR');
      expect(currentActor().staffId).toBe(directorId());
      await expect(staffService.issueAppCode(directorId())).rejects.toMatchObject({ code: 'UNKNOWN', message: 'demo-only' });
    });
  });
});
