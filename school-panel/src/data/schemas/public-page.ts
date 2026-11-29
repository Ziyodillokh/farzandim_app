import { z } from 'zod';
import { msg } from './common';

/**
 * Maktabning ochiq sahifasi (karta QR'i → `farzandimedu.uz/k/?s=<id>`).
 * Backend `backend/src/school/structure/public-page.ts` bilan BIR XIL qoidalar.
 */
export const PUBLIC_PAGE_LIMITS = { about: 1200, line: 80, link: 120, highlights: 8, highlight: 60 } as const;

export const PUBLIC_ID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const PUBLIC_PAGE_BASE = 'https://farzandimedu.uz/k/?s=';

export function publicPageUrl(publicId: string): string {
  return `${PUBLIC_PAGE_BASE}${publicId}`;
}

const text = (max: number) => z.string().trim().max(max, msg.tooLong).default('');
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "@maktab", "t.me/maktab", "https://t.me/maktab" → "maktab"; yaroqsiz → null. */
export function handleFrom(raw: string, hosts: readonly string[]): string | null {
  let v = raw.trim();
  if (!v) return '';
  for (const host of hosts) v = v.replace(new RegExp(`^(?:https?://)?(?:www\\.)?${escapeRe(host)}/`, 'i'), '');
  v = v.replace(/^@/, '').replace(/[/?#].*$/, '');
  return /^[A-Za-z0-9_.]{3,40}$/.test(v) ? v : null;
}

/** Faqat https sayt; "maktab.uz" → "https://maktab.uz"; yaroqsiz → null. */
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

const handle = (hosts: readonly string[]) =>
  z
    .string()
    .trim()
    .max(PUBLIC_PAGE_LIMITS.link, msg.tooLong)
    .default('')
    .transform((v, ctx) => {
      const h = handleFrom(v, hosts);
      if (h === null) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'errors.form.invalidHandle' });
        return z.NEVER;
      }
      return h;
    });

const website = z
  .string()
  .trim()
  .max(PUBLIC_PAGE_LIMITS.link, msg.tooLong)
  .default('')
  .transform((v, ctx) => {
    const url = normalizeWebsite(v);
    if (url === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'errors.form.invalidUrl' });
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
  showMap: z.boolean().default(false),
});

export type PublicPageInput = z.input<typeof publicPageSchema>;
export type PublicPage = z.output<typeof publicPageSchema>;

export const EMPTY_PUBLIC_PAGE: PublicPage = publicPageSchema.parse({});

/** Saqlangan (eski/buzilgan bo'lishi mumkin) qiymat → to'liq sahifa. */
export function readPublicPage(raw: unknown): PublicPage {
  const parsed = publicPageSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : EMPTY_PUBLIC_PAGE;
}
