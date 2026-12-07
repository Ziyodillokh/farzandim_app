import type { Holiday, NotifyPolicy, School, SchoolPublicPageView, Shift } from '@/data/contracts';
import { DEFAULT_NOTIFY_POLICY, ServiceError } from '@/data/contracts';
import {
  holidayInputSchema,
  notifyPolicySchema,
  primaryHomeworkSchema,
  schoolProfileSchema,
  schoolZoneSchema,
  type HolidayInput,
  type NotifyPolicyInput,
  type SchoolProfileInput,
  type SchoolZoneInput,
} from '@/data/schemas/school';
import { publicPageSchema, publicPageUrl, readPublicPage, type PublicPageInput } from '@/data/schemas/public-page';
import { parseOrThrow } from '@/data/schemas/validate';
import { type Actor, assertCan, currentActor, latency, writeAudit } from '../context';
import { getTables, transact } from '../db';
import type { Tables } from '../tables';

/** Logo — data URL (≤ 256 px, SVG/PNG/JPEG/WebP). */
const LOGO_PATTERN = /^data:image\/(png|jpeg|webp|svg\+xml);base64,/;
const MAX_LOGO_BYTES = 350_000;

/** Demo maktab QR'i farzandimedu.uz'dagi namuna sahifani ochadi (`/k/?s=DEMO`). */
export const DEMO_PUBLIC_ID = 'DEMO';

function publicView(school: School): SchoolPublicPageView {
  const publicId = school.publicId ?? DEMO_PUBLIC_ID;
  return { publicId, url: publicPageUrl(publicId), page: readPublicPage(school.publicPage) };
}

/** `school.update` jurnali; 1–4-sinflarda ilovadan uy ishi (P20c) almashsa — alohida matn va `params` (backend bilan bir xil). */
function writeProfileAudit(t: Tables, actor: Actor, before: School): void {
  const changed = Boolean(before.primaryHomework) !== Boolean(t.school.primaryHomework);
  const summary = changed
    ? `Maktab profili yangilandi: 1–4-sinflarda ilovadan uy ishi ${t.school.primaryHomework ? 'yoqildi' : "o'chirildi"}`
    : 'Maktab profili yangilandi';
  writeAudit(t, actor, 'SETTINGS', 'school.update', summary, t.school.id, before, t.school, changed ? { primaryHomework: t.school.primaryHomework ? 'on' : 'off' } : {});
}

export const schoolService = {
  /** Sokin soatlar (TZ U41) — `settings.manage`; sozlanmagan maktabda standart. */
  async getNotifyPolicy(): Promise<NotifyPolicy> {
    await latency(30, 80);
    assertCan(currentActor(), 'settings.manage');
    return { ...(getTables().notifyPolicy ?? DEFAULT_NOTIFY_POLICY) };
  },

  async updateNotifyPolicy(input: NotifyPolicyInput): Promise<NotifyPolicy> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'settings.manage');
    const policy = parseOrThrow(notifyPolicySchema, input);
    return transact((t) => {
      const before = t.notifyPolicy ?? DEFAULT_NOTIFY_POLICY;
      t.notifyPolicy = { ...policy };
      writeAudit(t, actor, 'SETTINGS', 'notifyPolicy.update', `Sokin soatlar: ${policy.quietFrom}–${policy.quietTo}`, t.school.id, before, policy, {
        from: policy.quietFrom,
        to: policy.quietTo,
      });
      return { ...policy };
    });
  },

  /** Karta QR'i va «Maktab haqida» sahifasi (Sozlamalar). */
  async getPublicPage(): Promise<SchoolPublicPageView> {
    await latency(30, 80);
    assertCan(currentActor(), 'settings.manage');
    return publicView(getTables().school);
  },

  async updatePublicPage(input: PublicPageInput): Promise<SchoolPublicPageView> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'settings.manage');
    const page = parseOrThrow(publicPageSchema, input);
    return transact((t) => {
      t.school = { ...t.school, publicId: t.school.publicId ?? DEMO_PUBLIC_ID, publicPage: page };
      writeAudit(t, actor, 'SETTINGS', 'school.publicPage', 'Maktabning ochiq sahifasi (karta QR) yangilandi', t.school.id, null, null, {});
      return publicView(t.school);
    });
  },

  /** Maktab profili — ochiq (kirish sahifasidagi nom va logo uchun ham). */
  async get(): Promise<{ school: School; shifts: Shift[]; holidays: Holiday[] }> {
    await latency(30, 80);
    const t = getTables();
    return { school: t.school, shifts: t.shifts, holidays: t.holidays };
  },

  async updateProfile(input: SchoolProfileInput): Promise<School> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'settings.manage');
    const data = parseOrThrow(schoolProfileSchema, input);
    return transact((t) => {
      const before = { ...t.school };
      t.school = { ...t.school, ...data };
      writeProfileAudit(t, actor, before);
      return t.school;
    });
  },

  /** 1–4-sinflarda ilovadan uy ishi (P20c) — faqat bayroq, profilning qolgan maydonlari o'zgarmaydi. */
  async setPrimaryHomework(enabled: boolean): Promise<School> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'settings.manage');
    const { primaryHomework } = parseOrThrow(primaryHomeworkSchema, { primaryHomework: enabled });
    return transact((t) => {
      const before = { ...t.school };
      t.school = { ...t.school, primaryHomework };
      writeProfileAudit(t, actor, before);
      return t.school;
    });
  },

  async setLogo(logo: string | null): Promise<School> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'settings.manage');
    if (logo !== null && (!LOGO_PATTERN.test(logo) || logo.length > MAX_LOGO_BYTES)) {
      throw new ServiceError('VALIDATION', 'logo');
    }
    return transact((t) => {
      t.school = { ...t.school, logo };
      writeAudit(t, actor, 'SETTINGS', logo ? 'school.logo' : 'school.logoRemove', logo ? 'Maktab logosi yangilandi' : 'Maktab logosi olib tashlandi', t.school.id, null, null, {});
      return t.school;
    });
  },

  /**
   * Maktab hududi (School Mode «faqat hududda»): markaz + radius. Telefon hududda ekanini bolaning telefoni o'zi
   * aniqlaydi — maktab joylashuvni ko'rmaydi.
   */
  async setZone(input: SchoolZoneInput): Promise<School> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'settings.manage');
    const { latitude, longitude, radiusM } = parseOrThrow(schoolZoneSchema, input);
    return transact((t) => {
      t.school = { ...t.school, latitude, longitude, zoneRadiusM: radiusM };
      writeAudit(t, actor, 'SETTINGS', 'school.zone', `Maktab hududi belgilandi (radius ${radiusM} m)`, t.school.id, null, null, { radius: String(radiusM) });
      return t.school;
    });
  },

  /** Hududni olib tashlash; School Mode «faqat hududda» yoqilgan bo'lsa — 409 ZONE_IN_USE. */
  async clearZone(): Promise<School> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'settings.manage');
    return transact((t) => {
      if (t.policies.some((p) => p.zoneRequired)) throw new ServiceError('CONFLICT', 'School Mode requires the school zone', 'ZONE_IN_USE');
      t.school = { ...t.school, latitude: null, longitude: null, zoneRadiusM: null };
      writeAudit(t, actor, 'SETTINGS', 'school.zoneRemove', 'Maktab hududi olib tashlandi', t.school.id, null, null, {});
      return t.school;
    });
  },

  async addHoliday(input: HolidayInput): Promise<Holiday> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'schoolMode.manage');
    const data = parseOrThrow(holidayInputSchema, input);
    return transact((t) => {
      if (t.holidays.some((h) => h.date === data.date)) throw new ServiceError('CONFLICT', data.date);
      const holiday: Holiday = { id: `hol-${data.date}`, ...data };
      t.holidays = [...t.holidays, holiday].sort((a, b) => a.date.localeCompare(b.date));
      writeAudit(t, actor, 'SCHOOL_MODE', 'holiday.create', `Bayram kuni qo'shildi: ${data.date} — ${data.name}`, holiday.id, null, null, {
        date: data.date,
        name: data.name,
      });
      return holiday;
    });
  },

  async removeHoliday(id: string): Promise<void> {
    await latency();
    const actor = currentActor();
    assertCan(actor, 'schoolMode.manage');
    transact((t) => {
      const holiday = t.holidays.find((h) => h.id === id);
      if (!holiday) throw new ServiceError('NOT_FOUND', id);
      t.holidays = t.holidays.filter((h) => h.id !== id);
      writeAudit(t, actor, 'SCHOOL_MODE', 'holiday.delete', `Bayram kuni olib tashlandi: ${holiday.date}`, id, null, null, { date: holiday.date });
    });
  },
};

/** Logoni brauzerda 256 px gacha kichraytirish (PNG data URL). */
export async function resizeLogo(file: File, size = 256): Promise<string> {
  if (file.type === 'image/svg+xml' && file.size < MAX_LOGO_BYTES * 0.7) {
    const text = await file.text();
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`;
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
    const scale = Math.min(1, size / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
