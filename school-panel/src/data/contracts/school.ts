import type { PublicPage } from '@/data/schemas/public-page';
import type { HhMm, Id, IsoDate, IsoWeekday } from './common';

export type School = {
  id: Id;
  name: string;
  shortName: string;
  city: string;
  address: string;
  phone: string;
  /** data:image/... yoki null — null bo'lsa bosh harflar ko'rsatiladi. */
  logo: string | null;
  academicYear: string; // "2026–2027"
  /** Kelgan vaqt smena boshidan shuncha daqiqa kech bo'lsa — "kechikdi". */
  lateAfterMinutes: number;
  /** Xodim smena boshlanishidan shuncha daqiqa oldin kelishi kerak (aks holda «kechikdi»). */
  staffArrivalLeadMinutes: number;
  quarters: Array<{ no: 1 | 2 | 3 | 4; start: IsoDate; end: IsoDate }>;
  /** 1–4-sinflarga o'qituvchi ilovasidan yozma uy ishi (TZ U20, P20c). Standart — o'chiq; panel orqali berish bunga bog'liq emas. */
  primaryHomework?: boolean;
  /** Maktab hududi (School Mode «faqat hududda»): markaz va radius (m). Belgilanmagan — null. */
  latitude?: number | null;
  longitude?: number | null;
  zoneRadiusM?: number | null;
  /** Karta QR'idagi ochiq identifikator (birinchi ochilganda yaratiladi). */
  publicId?: string | null;
  /** Ochiq sahifa matnlari (`publicPageSchema`). */
  publicPage?: unknown;
};

/** Sozlamalar → «Karta QR kodi»: QR manzili va «Maktab haqida» sahifasi. */
export type SchoolPublicPageView = { publicId: string; url: string; page: PublicPage };

export type BellPeriodKind = 'LESSON' | 'BREAK';
export type BellPeriod = { no: number; start: HhMm; end: HhMm; kind: BellPeriodKind };

export type Shift = {
  id: Id;
  name: string; // "1-smena"
  start: HhMm;
  end: HhMm;
  weekdays: IsoWeekday[];
  periods: BellPeriod[];
};

export type SchoolClass = {
  id: Id;
  grade: number; // 1..11
  letter: string; // "A"
  name: string; // "7-A"
  shiftId: Id;
  homeroomStaffId: Id | null;
  room: string;
};

export type Holiday = { id: Id; date: IsoDate; name: string };

/**
 * Sokin soatlar — maktab siyosati (TZ U41, `GET/PUT /school/settings/notifications`): bu vaqtda o'qituvchilar ilovasiga
 * shoshilinch bo'lmagan push bormaydi (ertalabki yig'mada keladi). Ota-onalar bu vaqtda ham yoza oladi.
 */
export type NotifyPolicy = { quietFrom: HhMm; quietTo: HhMm; quietSunday: boolean; quietHolidays: boolean };

/** Maktab sozlamani o'zgartirmagan bo'lsa (backend `DEFAULT_NOTIFY_POLICY`). */
export const DEFAULT_NOTIFY_POLICY: Readonly<NotifyPolicy> = Object.freeze({ quietFrom: '19:00', quietTo: '07:30', quietSunday: true, quietHolidays: true });
