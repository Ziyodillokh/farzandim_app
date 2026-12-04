import { HttpException } from '@nestjs/common';
import type { AppVersionEntry, AppVersionService } from '../../modules/app-version/app-version.service';
import { MobileVersionPolicy, toPlatform, versionCore } from './mobile-version.policy';

const ENTRY: AppVersionEntry = {
  android: { latest: '1.2.0', minSupported: '1.1.0', playStoreUrl: 'https://play.example/teacher' },
  ios: { latest: '1.2.0', minSupported: '1.0.5', appStoreUrl: 'https://apps.example/teacher' },
  releaseNotes: 'Yangi',
  isForceUpdate: false,
};

function policy(getVersion: jest.Mock = jest.fn(async () => ENTRY)) {
  return { policy: new MobileVersionPolicy({ getVersion } as unknown as AppVersionService), getVersion };
}

async function codeOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
    return null;
  } catch (error) {
    return error instanceof HttpException ? { status: error.getStatus(), body: error.getResponse() } : error;
  }
}

describe('versionCore / toPlatform', () => {
  it.each([
    ['1.2.3', '1.2.3'],
    ['1.2.3+45', '1.2.3'],
    [' 1.2 ', '1.2'],
    ['1.2.3-beta', null],
    ['abc', null],
    ['', null],
    [null, null],
  ])('%p → %p', (input, expected) => {
    expect(versionCore(input)).toBe(expected);
  });

  it('only IOS (any case) is iOS; everything else is Android', () => {
    expect(toPlatform('ios')).toBe('IOS');
    expect(toPlatform('IOS')).toBe('IOS');
    expect(toPlatform('ANDROID')).toBe('ANDROID');
    expect(toPlatform(undefined)).toBe('ANDROID');
  });
});

describe('MobileVersionPolicy.assertSupported', () => {
  it('rejects an Android build older than minSupported with 426 and the store link', async () => {
    const { policy: p } = policy();
    expect(await codeOf(p.assertSupported('ANDROID', '1.0.9+12'))).toEqual({
      status: 426,
      body: { code: 'UPDATE_REQUIRED', message: 'Please update the app', minVersion: '1.1.0', storeUrl: 'https://play.example/teacher' },
    });
  });

  it('uses the platform-specific minimum', async () => {
    const { policy: p } = policy();
    expect(await codeOf(p.assertSupported('IOS', '1.0.9'))).toBeNull();
    expect(await codeOf(p.assertSupported('IOS', '1.0.4'))).toMatchObject({ status: 426, body: { minVersion: '1.0.5', storeUrl: 'https://apps.example/teacher' } });
  });

  it('lets through current builds, missing or malformed headers', async () => {
    const { policy: p, getVersion } = policy();
    for (const version of ['1.1.0', '2.0.0', undefined, '', 'nonsense']) {
      expect(await codeOf(p.assertSupported('ANDROID', version))).toBeNull();
    }
    // Sarlavhasiz so'rov konfiguratsiyani o'qimaydi ham.
    expect(getVersion).toHaveBeenCalledTimes(1);
  });

  it('fails open when the version config cannot be read', async () => {
    const { policy: p } = policy(jest.fn(async () => Promise.reject(new Error('config missing'))));
    expect(await codeOf(p.assertSupported('ANDROID', '0.0.1'))).toBeNull();
  });

  it('caches the config for a minute', async () => {
    const { policy: p, getVersion } = policy();
    await p.assertSupported('ANDROID', '1.5.0');
    await p.assertSupported('IOS', '1.5.0');
    expect(getVersion).toHaveBeenCalledTimes(1);
  });
});

describe('MobileVersionPolicy.config', () => {
  it('reports required / available updates, store link and server time', async () => {
    const { policy: p } = policy();
    const before = Date.now();
    const view = await p.config('android', '1.1.5');
    expect(view).toMatchObject({
      platform: 'ANDROID',
      latest: '1.2.0',
      minSupported: '1.1.0',
      updateRequired: false,
      updateAvailable: true,
      storeUrl: 'https://play.example/teacher',
      releaseNotes: 'Yangi',
    });
    expect(view.serverTime).toBeGreaterThanOrEqual(before);
    expect((await p.config('ios', '1.0.0')).updateRequired).toBe(true);
    expect((await p.config('ios', undefined)).updateRequired).toBe(false);
  });
});
