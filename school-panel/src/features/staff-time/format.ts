import type { StaffDayState, StaffDayView, StaffExcuse } from '@/data/contracts';

export type BadgeTone = 'success' | 'warning' | 'destructive' | 'info' | 'secondary' | 'outline' | 'default';

/** Holat nishoni rangi: ichkarida — yashil, ketgan — ko'k, kelmagan — qizil, sababli — havorang. */
export const STATE_TONE: Record<StaffDayState, BadgeTone> = {
  IN: 'success',
  LEFT: 'default',
  EXCUSED: 'info',
  ABSENT: 'destructive',
  WAITING: 'outline',
  OFF: 'secondary',
  NO_CARD: 'outline',
};

type T = (key: 'staffTime.late' | 'staffTime.duration' | 'staffTime.kiosk.minutes', vars: Record<string, string | number>) => string;

/** Kechikish matni: soatdan kam — «12 daqiqa», ko'p — «8 soat 8 daq». */
export function lateText(minutes: number, t: T): string {
  return minutes < 60 ? t('staffTime.kiosk.minutes', { n: minutes }) : t('staffTime.duration', { h: Math.floor(minutes / 60), m: minutes % 60 });
}

/** Jadval nishoni: «+12 daq» yoki «+8 soat 8 daq». */
export function lateBadge(minutes: number, t: T): string {
  return minutes < 60 ? t('staffTime.late', { minutes }) : `+${t('staffTime.duration', { h: Math.floor(minutes / 60), m: minutes % 60 })}`;
}

/** 510 → «8:30» (soat:daqiqa). */
export function hoursLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

/** Ish soati (o'nlik, 1 xona) — Excel jami ustuni uchun. */
export function decimalHours(minutes: number): number {
  return Math.round((minutes / 60) * 10) / 10;
}

export type DayCodes = { absent: string; open: string } & Record<StaffExcuse, string>;

/**
 * Tabel katagi: ishlangan soat («8:30»), chiqish qayd etilmagan («+»), sababli kun belgisi,
 * o'tgan ish kunida yozuv yo'q — «kelmadi» belgisi; dam olish yoki kelajak — bo'sh.
 */
export function dayCode(day: StaffDayView | undefined, isPastWorkday: boolean, codes: DayCodes): string {
  if (!day) return isPastWorkday ? codes.absent : '';
  if (day.status === 'EXCUSED') return codes[day.excuse ?? 'OTHER'];
  if (day.workedMinutes !== null) return hoursLabel(day.workedMinutes);
  return codes.open;
}
