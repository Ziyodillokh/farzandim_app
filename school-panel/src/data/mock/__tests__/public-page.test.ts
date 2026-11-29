import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import QRCode from 'react-qr-code';
import { beforeEach, describe, expect, it } from 'vitest';

import { publicPageSchema } from '@/data/schemas/public-page';
import { splitLines, toInput } from '@/features/settings/components/public-page-card';
import { printableQrSvg } from '@/lib/qr-export';
import { getTables } from '../db';
import { DEMO_PUBLIC_ID, schoolService } from '../services/school';
import { freshDb, loginAs } from './helpers';

describe('karta QR: maktabning ochiq sahifasi', () => {
  beforeEach(() => {
    freshDb();
    loginAs('DIRECTOR');
  });

  it("demo QR namuna sahifani ochadi va bo'sh sahifadan boshlanadi", async () => {
    const view = await schoolService.getPublicPage();
    expect(view.publicId).toBe(DEMO_PUBLIC_ID);
    expect(view.url).toBe('https://farzandimedu.uz/k/?s=DEMO');
    expect(view.page.about).toBe('');
  });

  it('saqlaydi, havolalarni normallashtiradi va auditga yozadi', async () => {
    const view = await schoolService.updatePublicPage({
      about: 'Zamonaviy maktab',
      website: 'maktab14.uz',
      telegram: 'https://t.me/maktab14',
      highlights: ['IT sinf', ''],
    });
    expect(view.page).toMatchObject({ website: 'https://maktab14.uz', telegram: 'maktab14', highlights: ['IT sinf'] });
    expect((await schoolService.getPublicPage()).page.about).toBe('Zamonaviy maktab');
    expect(getTables().audit.some((a) => a.action === 'school.publicPage')).toBe(true);
  });

  it("noto'g'ri havola — forma xatosi; navbatchi tahrirlay olmaydi", async () => {
    await expect(schoolService.updatePublicPage({ website: 'javascript:alert(1)' })).rejects.toMatchObject({ code: 'VALIDATION' });
    loginAs('DUTY');
    await expect(schoolService.getPublicPage()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(schoolService.updatePublicPage({ about: 'x' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('publicPageSchema (backend bilan bir xil)', () => {
  it('handle, email va cheklovlar', () => {
    expect(publicPageSchema.parse({ instagram: '@maktab.14' }).instagram).toBe('maktab.14');
    expect(publicPageSchema.parse({ website: 'http://a.uz/x' }).website).toBe('https://a.uz/x');
    expect(publicPageSchema.safeParse({ telegram: 't.me/<x>' }).success).toBe(false);
    expect(publicPageSchema.safeParse({ email: 'nope' }).success).toBe(false);
    expect(publicPageSchema.safeParse({ highlights: Array(9).fill('a') }).success).toBe(false);
  });
});

describe('forma yordamchilari', () => {
  it("yo'nalishlar qatorlarga bo'linadi, bo'sh qatorlar tashlanadi", () => {
    expect(splitLines(' IT \n\nSport\n ')).toEqual(['IT', 'Sport']);
    const { highlights: _h, ...base } = publicPageSchema.parse({});
    void _h;
    const input = toInput({ ...base, highlightsText: 'IT\nSport' });
    expect(input.highlights).toEqual(['IT', 'Sport']);
    expect(input).not.toHaveProperty('highlightsText');
  });
});

describe('QR fayl eksporti', () => {
  it('oq hoshiyali mustaqil SVG beradi', () => {
    const markup = renderToStaticMarkup(createElement(QRCode, { value: 'https://farzandimedu.uz/k/?s=AB3CD4EF', level: 'M' }));
    const n = Number(/viewBox="0 0 (\d+) /.exec(markup)?.[1]);
    expect(n).toBeGreaterThan(20);
    const svg = printableQrSvg(markup);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain(`viewBox="-4 -4 ${n + 8} ${n + 8}"`);
    expect(svg).toContain('fill="#FFFFFF"');
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('kutilmagan matnni rad etadi', () => {
    expect(() => printableQrSvg('<div/>')).toThrow();
  });
});
