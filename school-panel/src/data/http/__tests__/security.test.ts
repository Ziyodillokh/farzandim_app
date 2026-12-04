import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ServiceError } from '@/data/contracts';
import { setAccessToken, setRefreshHandler } from '../client';
import { disableTotp, enableTotp, listSessions, requestAccountDeletion, revokeSession, setupTotp } from '../security';
import { currentMe } from '../session';

type Call = { url: string; method: string; body: unknown };

const me = (totpEnabled: boolean) => ({
  staff: { id: 's1', fullName: 'Rahimova Nigora', role: 'TEACHER', position: 'Fizika', phone: '', email: '', username: 'nigora', photo: null, portrait: null },
  school: { id: 'sc1', code: 'maktab-24', name: '24-maktab', shortName: '24', logo: null },
  scope: 'OWN_CLASS',
  classIds: ['c1'],
  permissions: ['classes.view'],
  mustChangePassword: false,
  totpEnabled,
});

function mockFetch(responses: Array<{ status: number; body?: unknown }>): Call[] {
  const calls: Call[] = [];
  const queue = [...responses];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, method: String(init.method), body: init.body ? JSON.parse(String(init.body)) : undefined });
      const next = queue.shift() ?? { status: 500 };
      return new Response(next.body === undefined ? null : JSON.stringify(next.body), { status: next.status });
    }),
  );
  return calls;
}

describe('hisob xavfsizligi (2FA, «Qurilmalarim»)', () => {
  beforeEach(() => {
    setAccessToken('t1');
    setRefreshHandler(async () => false);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('2FA sozlash — yangi sir va QR manzili', async () => {
    const calls = mockFetch([{ status: 200, body: { secret: 'JBSWY3DPEHPK3PXP', otpauthUrl: 'otpauth://totp/x' } }]);
    await expect(setupTotp()).resolves.toEqual({ secret: 'JBSWY3DPEHPK3PXP', otpauthUrl: 'otpauth://totp/x' });
    expect(calls[0]).toMatchObject({ url: '/api/school/auth/2fa/setup', method: 'POST' });
  });

  it('yoqish: kod yuboriladi va `me` qayta o\'qiladi (totpEnabled → true)', async () => {
    const calls = mockFetch([{ status: 204 }, { status: 200, body: me(true) }]);
    await enableTotp('123456');
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['POST /api/school/auth/2fa/enable', 'GET /api/school/auth/me']);
    expect(calls[0]!.body).toEqual({ code: '123456' });
    expect(currentMe()?.totpEnabled).toBe(true);
  });

  it('noto\'g\'ri kod — maydon xatosi, `me` o\'zgarmaydi', async () => {
    const calls = mockFetch([{ status: 400, body: { code: 'VALIDATION', message: 'code: errors.auth.totpInvalid' } }]);
    const error = await enableTotp('000000').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ServiceError);
    expect(error).toMatchObject({ code: 'VALIDATION', message: 'code: errors.auth.totpInvalid' });
    expect(calls).toHaveLength(1);
  });

  it('o\'chirish: parol yuboriladi va `me` qayta o\'qiladi (totpEnabled → false)', async () => {
    const calls = mockFetch([{ status: 204 }, { status: 200, body: me(false) }]);
    await disableTotp('Parol-2026!');
    expect(calls[0]).toMatchObject({ url: '/api/school/auth/2fa/disable', method: 'POST', body: { password: 'Parol-2026!' } });
    expect(currentMe()?.totpEnabled).toBe(false);
  });

  it('qurilmalar ro\'yxati va chiqarish', async () => {
    const item = {
      id: 'a1b2',
      channel: 'MOBILE',
      deviceName: 'Samsung A14',
      devicePlatform: 'ANDROID',
      appVersion: '1.0.0',
      userAgent: null,
      createdAt: '2026-12-04T08:00:00.000Z',
      lastUsedAt: '2026-12-04T09:00:00.000Z',
      current: false,
    };
    const calls = mockFetch([{ status: 200, body: { items: [item] } }, { status: 204 }]);
    await expect(listSessions()).resolves.toEqual([item]);
    await expect(revokeSession('a1b2/../x')).resolves.toBeUndefined();
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['GET /api/school/auth/sessions', 'DELETE /api/school/auth/sessions/a1b2%2F..%2Fx']);
  });

  it('hisobni o\'chirish so\'rovi — tasdiq va joriy parol bilan POST; direktor / psixolog — 409 CONFLICT', async () => {
    const view = { requestedAt: '2026-12-04T09:00:00.000Z', anonymizeAfter: '2027-01-03T09:00:00.000Z' };
    const calls = mockFetch([
      { status: 200, body: view },
      { status: 409, body: { statusCode: 409, code: 'CONFLICT', message: 'deletion: operator' } },
    ]);
    await expect(requestAccountDeletion('Parol-2026!')).resolves.toEqual(view);
    expect(calls[0]).toMatchObject({ url: '/api/school/auth/deletion-request', method: 'POST', body: { confirm: true, password: 'Parol-2026!' } });
    await expect(requestAccountDeletion('Parol-2026!')).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});
