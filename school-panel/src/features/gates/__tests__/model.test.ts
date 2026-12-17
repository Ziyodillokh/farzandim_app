import { describe, expect, it } from 'vitest';

import {
  GATE_GUIDE_URL,
  gateInstallCommand,
  gateInstallOrigin,
  gateWarnings,
  isPairingDone,
  momentPattern,
  offlineFor,
  pairCodeMinutesLeft,
  suggestGateName,
} from '../model';

const MINUTE = 60_000;
const now = new Date(2026, 9, 12, 10, 0);
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

describe("o'rnatish buyrug'i", () => {
  it('kod oxirida, skript /gate/install.sh dan; oxiridagi «/» olib tashlanadi', () => {
    expect(gateInstallCommand('https://farzandimedu.uz', 'K7MQ-2XPA')).toBe('wget -nv -O- https://farzandimedu.uz/gate/install.sh | sudo sh -s -- K7MQ-2XPA');
    expect(gateInstallCommand('https://maktab.example.uz/', 'ABCD-EFGH')).toBe('wget -nv -O- https://maktab.example.uz/gate/install.sh | sudo sh -s -- ABCD-EFGH');
  });

  it("sayt: haqiqiy rejimda brauzer manzili, demo'da (yoki manzil noma'lum bo'lsa) production", () => {
    expect(gateInstallOrigin(true, 'https://maktab.example.uz')).toBe('https://maktab.example.uz');
    expect(gateInstallOrigin(false, 'http://127.0.0.1:4402')).toBe('https://farzandimedu.uz');
    expect(gateInstallOrigin(true, null)).toBe('https://farzandimedu.uz');
    expect(GATE_GUIDE_URL).toBe('https://farzandimedu.uz/gate/');
  });
});

describe("«Aloqa yo'q · N …»", () => {
  it('daqiqa (kamida 1), soat, kun; aloqa bo\'lmagan bo\'lsa null', () => {
    expect(offlineFor(null, now)).toBeNull();
    expect(offlineFor(ago(20_000), now)).toEqual({ unit: 'minutes', count: 1 });
    expect(offlineFor(ago(4 * MINUTE + 59_000), now)).toEqual({ unit: 'minutes', count: 4 });
    expect(offlineFor(ago(59 * MINUTE), now)).toEqual({ unit: 'minutes', count: 59 });
    expect(offlineFor(ago(60 * MINUTE), now)).toEqual({ unit: 'hours', count: 1 });
    expect(offlineFor(ago(23 * 60 * MINUTE + 59 * MINUTE), now)).toEqual({ unit: 'hours', count: 23 });
    expect(offlineFor(ago(3 * 24 * 60 * MINUTE), now)).toEqual({ unit: 'days', count: 3 });
  });
});

describe('vaqt formati', () => {
  it('bugun — soat, boshqa kun — sana bilan', () => {
    expect(momentPattern(new Date(2026, 9, 12, 0, 5), now)).toBe('HH:mm');
    expect(momentPattern(new Date(2026, 9, 11, 23, 55), now)).toBe('d MMM, HH:mm');
    expect(momentPattern(new Date(2025, 9, 12, 10, 0), now)).toBe('d MMM, HH:mm');
  });
});

describe('ulash kodi', () => {
  it('qolgan daqiqalar yuqoriga yaxlitlanadi; muddati o\'tgan — 0', () => {
    const at = (ms: number) => new Date(now.getTime() + ms).toISOString();
    expect(pairCodeMinutesLeft(at(30 * MINUTE), now)).toBe(30);
    expect(pairCodeMinutesLeft(at(29 * MINUTE + 1), now)).toBe(30);
    expect(pairCodeMinutesLeft(at(1_000), now)).toBe(1);
    expect(pairCodeMinutesLeft(at(0), now)).toBe(0);
    expect(pairCodeMinutesLeft(at(-MINUTE), now)).toBe(0);
  });

  it('«Ulandi ✓»: onlayn va pairedAt kod berilgandagidan o\'zgargan', () => {
    const before = ago(86_400_000);
    expect(isPairingDone(undefined, null)).toBe(false);
    expect(isPairingDone({ state: 'PENDING', pairedAt: null }, null)).toBe(false);
    expect(isPairingDone({ state: 'ONLINE', pairedAt: ago(1_000) }, null)).toBe(true);
    // Qayta ulash: eski kalit bilan onlayn turgan qurilma hali yangi kod bilan ulanmagan.
    expect(isPairingDone({ state: 'ONLINE', pairedAt: before }, before)).toBe(false);
    expect(isPairingDone({ state: 'ONLINE', pairedAt: ago(1_000) }, before)).toBe(true);
    expect(isPairingDone({ state: 'OFFLINE', pairedAt: ago(1_000) }, before)).toBe(false);
  });
});

describe('yangi qurilma nomi', () => {
  const numbered = (n: number) => `${n}-kirish`;

  it("birinchisi «Asosiy kirish», keyin birinchi bo'sh raqam", () => {
    expect(suggestGateName([], 'Asosiy kirish', numbered)).toBe('Asosiy kirish');
    expect(suggestGateName(['Sport zali'], 'Asosiy kirish', numbered)).toBe('Asosiy kirish');
    expect(suggestGateName([' asosiy kirish '], 'Asosiy kirish', numbered)).toBe('2-kirish');
    expect(suggestGateName(['Asosiy kirish', '2-kirish', '4-kirish'], 'Asosiy kirish', numbered)).toBe('3-kirish');
    expect(suggestGateName(['Asosiy kirish', '2-kirish', '3-kirish'], 'Asosiy kirish', numbered)).toBe('4-kirish');
  });
});

describe('ogohlantirishlar', () => {
  it('navbat va soat faqat ulangan qurilmada; soat — faqat aniq false bo\'lsa', () => {
    expect(gateWarnings({ state: 'ONLINE', queueSize: 3, clockSynced: false })).toEqual({ queue: 3, clockUnsynced: true });
    expect(gateWarnings({ state: 'OFFLINE', queueSize: 0, clockSynced: null })).toEqual({ queue: 0, clockUnsynced: false });
    expect(gateWarnings({ state: 'ONLINE', queueSize: 0, clockSynced: true })).toEqual({ queue: 0, clockUnsynced: false });
    expect(gateWarnings({ state: 'PENDING', queueSize: 5, clockSynced: false })).toEqual({ queue: 0, clockUnsynced: false });
  });
});
