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

  it('registr va ajratgichdan qat\'i nazar; sir / parol / otpauth bo\'lakli har qanday kalit; DTO dagi sirlar', () => {
    expect(findNeverOnMobileKey({ card_key: 'x' })).toBe('card_key');
    expect(findNeverOnMobileKey({ KIOSKSECRET: 'x' })).toBe('KIOSKSECRET');
    expect(findNeverOnMobileKey({ setup: { secret: 'JBSW', otpauthUrl: 'otpauth://' } })).not.toBeNull();
    expect(findNeverOnMobileKey({ guardian: { inviteCode: 'AB12CD34' } })).toBe('inviteCode');
    expect(findNeverOnMobileKey({ issued: { login: 'a', temporaryPassword: 'x' } })).toBe('temporaryPassword');
    expect(findNeverOnMobileKey({ clientSecretRef: 'x' })).toBe('clientSecretRef');
    // Bayroq / son — sir emas: `/auth/me` dagi `mustChangePassword: true` o'tadi; aniq taqiqlangan kalit esa har qanday qiymatda.
    expect(findNeverOnMobileKey({ mustChangePassword: true, totpEnabled: false, passwordResetCount: 2 })).toBeNull();
    expect(findNeverOnMobileKey({ passwordHash: null })).toBe('passwordHash');
  });

  it('qurilma va push kalitlari, avtorizatsiya sarlavhasi, JWT, API kaliti — aniq taqiqlangan', () => {
    for (const key of ['pushToken', 'fcmToken', 'devicePublicKey', 'authorization', 'jwt', 'apiKey', 'push_token', 'API-KEY']) {
      expect(findNeverOnMobileKey({ session: { [key]: 'x' } })).toBe(key);
    }
    expect(findNeverOnMobileKey({ devicePublicKey: null })).toBe('devicePublicKey');
  });

  it("«token» bo'lakli kalit — faqat bo'sh bo'lmagan matn qiymatda; son / bayroq / bo'sh — o'tadi", () => {
    expect(findNeverOnMobileKey({ setupToken: 'abc' })).toBe('setupToken');
    expect(findNeverOnMobileKey({ items: [{ token: 'abc' }] })).toBe('token');
    expect(findNeverOnMobileKey({ tokenVersion: 3, hasPushToken: true, resetToken: '', nextToken: null })).toBeNull();
  });

  it("qiymat ichidagi S3 imzoli havola (X-Amz-Signature) — istalgan kalit va massivda bloklanadi", () => {
    const presigned = 'https://s3.example.uz/bucket/a.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=abc123';
    expect(findNeverOnMobileKey({ photo: { url: presigned } })).toBe('url');
    expect(findNeverOnMobileKey({ urls: [presigned] })).toBe('<signed-url>');
    expect(findNeverOnMobileKey({ url: presigned.toLowerCase() })).toBe('url');
    expect(findNeverOnMobileKey({ note: 'X-Amz-Signature haqida matn', url: 'https://parvoz.uz/a.jpg' })).toBeNull();
    // Ota-ona xabari yoki uy ishi matnida shu qator uchrasa ham — havola emas, javob to'silmaydi.
    expect(findNeverOnMobileKey({ text: 'nusxa: ?X-Amz-Signature=abc' })).toBeNull();
  });

  it('mijoz ko\'radigan shakl: toJSON kuzatiladi; ikkilik ma\'lumot va oqim kalitsiz', () => {
    const hidden = { toJSON: () => ({ passwordHash: 'h' }) };
    expect(findNeverOnMobileKey({ item: hidden })).toBe('passwordHash');
    expect(findNeverOnMobileKey({ at: new Date(), file: Buffer.alloc(100_000) })).toBeNull();
    expect(findNeverOnMobileKey({ stream: { pipe: () => undefined, secretInternals: 1 } })).toBeNull();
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
