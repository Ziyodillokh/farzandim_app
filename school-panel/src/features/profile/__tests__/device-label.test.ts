import { describe, expect, it } from 'vitest';

import type { StaffSessionView } from '@/data/http/security';
import { browserOf, deviceLabel, systemOf } from '../device-label';

const UA = {
  chromeWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  yandex: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 YaBrowser/24.10.0.0 Safari/537.36',
  opera: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0',
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  chromeIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  firefoxLinux: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
};

const session = (over: Partial<StaffSessionView>): StaffSessionView => ({
  id: 's',
  channel: 'WEB',
  deviceName: null,
  devicePlatform: null,
  appVersion: null,
  userAgent: null,
  createdAt: '2026-12-04T08:00:00.000Z',
  lastUsedAt: '2026-12-04T08:00:00.000Z',
  current: false,
  ...over,
});

describe('browserOf / systemOf', () => {
  it.each([
    [UA.chromeWindows, 'Chrome', 'Windows'],
    [UA.edge, 'Edge', 'Windows'],
    [UA.yandex, 'Yandex Browser', 'Windows'],
    [UA.opera, 'Opera', 'Windows'],
    [UA.safariMac, 'Safari', 'macOS'],
    [UA.chromeIphone, 'Chrome', 'iOS'],
    [UA.firefoxAndroid, 'Firefox', 'Android'],
    [UA.firefoxLinux, 'Firefox', 'Linux'],
  ])('%s', (ua, browser, system) => {
    expect(browserOf(ua)).toBe(browser);
    expect(systemOf(ua)).toBe(system);
  });

  it('unknown or missing user agent', () => {
    expect(browserOf(null)).toBeNull();
    expect(systemOf('curl/8.0')).toBeNull();
  });
});

describe('deviceLabel', () => {
  it('phone: device name with platform and app version', () => {
    expect(deviceLabel(session({ channel: 'MOBILE', deviceName: 'Samsung A14', devicePlatform: 'ANDROID', appVersion: '1.0.2' }), 'Telefon')).toEqual({
      title: 'Samsung A14',
      detail: 'Android · v1.0.2',
    });
    expect(deviceLabel(session({ channel: 'MOBILE', devicePlatform: 'IOS' }), 'Telefon')).toEqual({ title: 'Telefon', detail: 'iOS' });
  });

  it('panel: browser and operating system, fallback when unknown', () => {
    expect(deviceLabel(session({ userAgent: UA.yandex }), 'Brauzer')).toEqual({ title: 'Yandex Browser', detail: 'Windows' });
    expect(deviceLabel(session({ userAgent: null }), 'Brauzer')).toEqual({ title: 'Brauzer', detail: null });
  });
});
