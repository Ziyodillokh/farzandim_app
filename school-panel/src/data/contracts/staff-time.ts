import type { CardKind, CardStatus } from './cards';
import type { Id, IsoDate, IsoDateTime } from './common';
import type { RoleKey } from './people';

/** Xodim kunining holati (backend `SchoolStaffDayStatus`). */
export type StaffDayStatus = 'PRESENT' | 'LATE' | 'EXCUSED';
/** Sababli kun turi: kasallik, ta'til, xizmat safari, boshqa. */
export type StaffExcuse = 'SICK' | 'VACATION' | 'TRIP' | 'OTHER';
/** Kunlik ko'rinish: ichkarida, ketgan, sababli, kelmagan, hali vaqti bor, dam olish kuni, karta yo'q (ma'lumot yo'q). */
export type StaffDayState = 'IN' | 'LEFT' | 'EXCUSED' | 'ABSENT' | 'WAITING' | 'OFF' | 'NO_CARD';

export type StaffCard = {
  id: Id;
  number: string;
  uid: string;
  kind: CardKind;
  status: CardStatus;
  staffId: Id;
  staffName: string;
  position: string;
  role: RoleKey;
  issuedAt: IsoDateTime;
  lastTapAt: IsoDateTime | null;
  blockedAt: IsoDateTime | null;
  blockedReason: string | null;
};

export type AssignedStaffCard = StaffCard & { replacedNumber: string | null };

/** Xodim kartasi partiyasi (bosmaxona navbati): raqam ajratilgan, chip hali bog'lanmagan. */
export type StaffCardReservation = {
  id: Id;
  number: string;
  staffId: Id;
  staffName: string;
  position: string;
  role: RoleKey;
  /** Xodimning rasmi bor — bosmaxona arxiviga «<raqam>.jpg» bo'lib tushadi. */
  hasPhoto: boolean;
  createdAt: IsoDateTime;
};

export type StaffDayView = {
  date: IsoDate;
  status: StaffDayStatus;
  /** Birinchi kirish / oxirgi chiqish — Toshkent «HH:MM». */
  inAt: string | null;
  outAt: string | null;
  inside: boolean;
  lateMinutes: number;
  /** Birinchi kirishdan oxirgi chiqishgacha; hali ichkarida — null. */
  workedMinutes: number | null;
  source: 'CARD' | 'MANUAL' | 'QR' | 'KIOSK' | 'SYSTEM';
  excuse: StaffExcuse | null;
  note: string | null;
};

export type StaffDayItem = {
  staffId: Id;
  fullName: string;
  position: string;
  role: RoleKey;
  portrait: string | null;
  card: { number: string; status: CardStatus } | null;
  /** Kutilgan kelish (smena boshi − sozlama); dam olish kuni — null. */
  expectedAt: string | null;
  state: StaffDayState;
  day: StaffDayView | null;
};

export type StaffDayBoard = {
  date: IsoDate;
  today: IsoDate;
  leadMinutes: number;
  summary: { total: number; present: number; late: number; inside: number; left: number; excused: number; absent: number; waiting: number; off: number; noCard: number };
  items: StaffDayItem[];
};

export type StaffMonthTotals = { present: number; late: number; lateMinutes: number; excused: number; absent: number; workedMinutes: number };

export type StaffMonthRow = {
  staffId: Id;
  fullName: string;
  position: string;
  role: RoleKey;
  /** «Kelmadi» hisoblanadigan ish kunlari: smenasi bor, bayram emas, birinchi kartasi berilgandan keyin. */
  workdays: IsoDate[];
  days: Record<IsoDate, StaffDayView>;
  totals: StaffMonthTotals;
};

export type StaffMonth = {
  month: string;
  today: IsoDate;
  dates: Array<{ date: IsoDate; weekday: number; holiday: boolean }>;
  rows: StaffMonthRow[];
};

export type MyStaffMonth = { month: string; today: IsoDate; dates: StaffMonth['dates']; row: StaffMonthRow | null };

/** Qo'lda tuzatish: vaqtlar (karta unutilgan), sababli kun yoki yozuvni o'chirish. */
export type StaffDayCorrection =
  | { kind: 'TIMES'; inAt: string; outAt?: string; note?: string }
  | { kind: 'EXCUSED'; excuse: StaffExcuse; note?: string }
  | { kind: 'CLEAR' };

/** Kioskda yaqinda tegizilgan, hali hech kimga biriktirilmagan karta (backend `StaffCardsService.recentUnknown`). */
export type UnknownCardTap = { uid: string; lastTappedAt: IsoDateTime; taps: number };
