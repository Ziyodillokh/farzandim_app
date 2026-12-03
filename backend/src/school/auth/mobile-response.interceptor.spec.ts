import { CallHandler, ExecutionContext, InternalServerErrorException } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { findNeverOnMobileKey, SchoolMobileResponseInterceptor } from './mobile-response.interceptor';

function contextFor(channel: 'WEB' | 'MOBILE' | undefined): ExecutionContext {
  const request = { method: 'GET', url: '/api/school/x', schoolActor: channel ? { staffId: 's1', channel } : undefined };
  return { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
}
const handler = (body: unknown): CallHandler => ({ handle: () => of(body) });

describe('mobil javob himoyasi (TZ P06)', () => {
  it('taqiqlangan kalitni istalgan chuqurlikda, ob\'ekt va massiv ichida topadi', () => {
    expect(findNeverOnMobileKey({ school: { name: 'A', cardKey: 'v1.x' } })).toBe('cardKey');
    expect(findNeverOnMobileKey({ students: [{ id: '1' }, { id: '2', birthDate: '2014-01-01' }] })).toBe('birthDate');
    expect(findNeverOnMobileKey([{ a: [{ b: { totpSecret: 'X' } }] }])).toBe('totpSecret');
  });

  it('toza javob, null va oddiy qiymatlar o\'tadi', () => {
    expect(findNeverOnMobileKey({ staff: { fullName: 'A', phone: '+998' }, classIds: ['c1'] })).toBeNull();
    for (const value of [null, undefined, 'matn', 42, true, []]) expect(findNeverOnMobileKey(value)).toBeNull();
  });

  it('MOBILE sessiyada taqiqlangan kalitli javob — 500 MOBILE_RESPONSE_BLOCKED, toza javob o\'zgarmaydi', async () => {
    const interceptor = new SchoolMobileResponseInterceptor();

    await expect(lastValueFrom(interceptor.intercept(contextFor('MOBILE'), handler({ passwordHash: 'h' })))).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
    await expect(lastValueFrom(interceptor.intercept(contextFor('MOBILE'), handler({ ok: true })))).resolves.toEqual({ ok: true });
  });

  it('panel (WEB) javoblariga tegmaydi', async () => {
    const interceptor = new SchoolMobileResponseInterceptor();
    const body = { school: { cardKey: 'panel-only' } };

    await expect(lastValueFrom(interceptor.intercept(contextFor('WEB'), handler(body)))).resolves.toBe(body);
    await expect(lastValueFrom(interceptor.intercept(contextFor(undefined), handler(body)))).resolves.toBe(body);
  });
});
