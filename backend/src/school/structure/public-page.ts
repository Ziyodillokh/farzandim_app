// Maktabning ochiq sahifasi — NFC karta orqasidagi QR shu sahifaga olib boradi:
// `https://farzandimedu.uz/k/?s=<publicId>` → «Maktab haqida» va «Parvoz haqida».
// Sxema panel `school-panel/src/data/schemas/public-page.ts` bilan bir xil.

import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { msg } from '../common/school-zod';

/** QR'dagi maktab identifikatori: 8 belgi, adashtiriladigan 0/O/1/I/L yo'q — kartaga bosilgach o'zgarmaydi. */
export const PUBLIC_ID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const PUBLIC_ID_LENGTH = 8;
export const PUBLIC_ID_PATTERN = new RegExp(`^[${PUBLIC_ID_ALPHABET}]{${PUBLIC_ID_LENGTH}}$`);

/** Karta QR'i shu manzilga olib boradi (veb-sayt `website/public/k/`). */
export const PUBLIC_PAGE_BASE = 'https://farzandimedu.uz/k/?s=';

export const PUBLIC_PAGE_LIMITS = {
  about: 1200,
  line: 80,
  link: 120,
  highlights: 8,
  highlight: 60,
} as const;

export function randomPublicId(rand: (min: number, max: number) => number = randomInt): string {
  let id = '';
  for (let i = 0; i < PUBLIC_ID_LENGTH; i += 1) id += PUBLIC_ID_ALPHABET[rand(0, PUBLIC_ID_ALPHABET.length)];
  return id;
}

/** `?s=` qiymati: katta harfga, bo'shliq/chiziqsiz; noto'g'ri bo'lsa null. */
export function normalizePublicId(raw: string): string | null {
  const id = raw.replace(/[\s-]/g, '').toUpperCase();
  return PUBLIC_ID_PATTERN.test(id) ? id : null;
}

export function publicPageUrl(publicId: string): string {
  return `${PUBLIC_PAGE_BASE}${publicId}`;
}

const text = (max: number) => z.string().trim().max(max, msg.tooLong).default('');

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "@maktab", "t.me/maktab", "https://t.me/maktab" → "maktab"; yaroqsiz → null. */
export function handleFrom(raw: string, hosts: readonly string[]): string | null {
  let v = raw.trim();
  if (!v) return '';
  for (const host of hosts) {
    v = v.replace(new RegExp(`^(?:https?://)?(?:www\\.)?${escapeRe(host)}/`, 'i'), '');
  }
  v = v.replace(/^@/, '').replace(/[/?#].*$/, '');
  return /^[A-Za-z0-9_.]{3,40}$/.test(v) ? v : null;
}

const handle = (hosts: readonly string[]) =>
  z
    .string()
    .trim()
    .max(PUBLIC_PAGE_LIMITS.link, msg.tooLong)
    .default('')
    .transform((v, ctx) => {
      const h = handleFrom(v, hosts);
      if (h === null) {
        ctx.addIssue({ code: 'custom', message: 'errors.form.invalidHandle' });
        return z.NEVER;
      }
      return h;
    });

/** Faqat https sayt; "maktab.uz" → "https://maktab.uz". */
export function normalizeWebsite(raw: string): string | null {
  const v = raw.trim();
  if (!v) return '';
  const withScheme = /^https?:\/\//i.test(v) ? v.replace(/^http:/i, 'https:') : `https://${v}`;
  try {
    const url = new URL(withScheme);
    if (!url.hostname.includes('.') || url.username || url.password) return null;
    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

const website = z
  .string()
  .trim()
  .max(PUBLIC_PAGE_LIMITS.link, msg.tooLong)
  .default('')
  .transform((v, ctx) => {
    const url = normalizeWebsite(v);
    if (url === null) {
      ctx.addIssue({ code: 'custom', message: 'errors.form.invalidUrl' });
      return z.NEVER;
    }
    return url;
  });

export const publicPageSchema = z.object({
  about: text(PUBLIC_PAGE_LIMITS.about),
  /** Tashkil topgan yil; 0 — ko'rsatilmaydi. */
  founded: z.coerce.number().int().min(0).max(2100).default(0),
  grades: text(PUBLIC_PAGE_LIMITS.line),
  languages: text(PUBLIC_PAGE_LIMITS.line),
  hours: text(PUBLIC_PAGE_LIMITS.line),
  director: text(PUBLIC_PAGE_LIMITS.line),
  highlights: z
    .array(z.string().trim().max(PUBLIC_PAGE_LIMITS.highlight, msg.tooLong))
    .max(PUBLIC_PAGE_LIMITS.highlights, msg.tooLong)
    .default([])
    .transform((items) => items.filter(Boolean)),
  website,
  telegram: handle(['t.me', 'telegram.me']),
  instagram: handle(['instagram.com']),
  email: z.string().trim().email(msg.email).or(z.literal('')).default(''),
  /** Maktab hududi markazini xaritada ko'rsatish (hudud belgilangan bo'lsa). */
  showMap: z.boolean().default(false),
});

export type PublicPage = z.output<typeof publicPageSchema>;

export const EMPTY_PUBLIC_PAGE: PublicPage = publicPageSchema.parse({});

/** DB'dagi JSON (eski/buzilgan bo'lishi mumkin) → to'liq sahifa; yaroqsiz bo'lsa bo'sh. */
export function readPublicPage(raw: unknown): PublicPage {
  const parsed = publicPageSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : EMPTY_PUBLIC_PAGE;
}

type SchoolForPublic = {
  name: string;
  shortName: string;
  city: string;
  address: string;
  phone: string;
  logo: string | null;
  latitude: number | null;
  longitude: number | null;
  publicPage: unknown;
};

/** Sessiyasiz ko'rinish: faqat maktab o'zi ochiq qilgan ma'lumot (kalitlar, kod, hudud radiusi yo'q). */
export function toPublicSchoolView(s: SchoolForPublic) {
  const { showMap, ...page } = readPublicPage(s.publicPage);
  const hasPoint = s.latitude !== null && s.longitude !== null;
  return {
    name: s.name,
    shortName: s.shortName,
    city: s.city,
    address: s.address,
    phone: s.phone,
    logo: s.logo,
    ...page,
    map: showMap && hasPoint ? { lat: s.latitude, lng: s.longitude } : null,
  };
}
