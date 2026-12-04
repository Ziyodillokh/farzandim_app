// «Qurilmalarim» qatori sarlavhasi: ilova — telefon nomi va versiya; panel — brauzer va operatsion tizim (User-Agent'dan).

import type { StaffSessionView } from '@/data/http/security';

/** Tartib muhim: Edge, Opera va Yandex User-Agent'ida ham «Chrome» bor. */
const BROWSERS: ReadonlyArray<[RegExp, string]> = [
  [/YaBrowser\//, 'Yandex Browser'],
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];

const SYSTEMS: ReadonlyArray<[RegExp, string]> = [
  [/Android/, 'Android'],
  [/iPhone|iPad|iPod/, 'iOS'],
  [/CrOS/, 'ChromeOS'],
  [/Windows/, 'Windows'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/Linux/, 'Linux'],
];

const match = (ua: string, table: ReadonlyArray<[RegExp, string]>): string | null => table.find(([re]) => re.test(ua))?.[1] ?? null;

export function browserOf(userAgent: string | null): string | null {
  return userAgent ? match(userAgent, BROWSERS) : null;
}

export function systemOf(userAgent: string | null): string | null {
  return userAgent ? match(userAgent, SYSTEMS) : null;
}

export interface DeviceLabel {
  title: string;
  /** Ikkinchi qator: platforma va ilova versiyasi yoki operatsion tizim; noma'lum — `null`. */
  detail: string | null;
}

/** `fallback` — nom aniqlanmasa (masalan, «Brauzer» / «Telefon»). */
export function deviceLabel(session: StaffSessionView, fallback: string): DeviceLabel {
  if (session.channel === 'MOBILE') {
    const platform = session.devicePlatform === 'IOS' ? 'iOS' : session.devicePlatform === 'ANDROID' ? 'Android' : null;
    const parts = [platform, session.appVersion ? `v${session.appVersion}` : null].filter(Boolean);
    return { title: session.deviceName ?? fallback, detail: parts.length > 0 ? parts.join(' · ') : null };
  }
  return { title: browserOf(session.userAgent) ?? fallback, detail: systemOf(session.userAgent) };
}
