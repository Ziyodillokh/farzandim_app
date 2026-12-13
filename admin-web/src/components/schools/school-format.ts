import type { AdminSchool, SchoolStaffRole } from '@/types/api.types';

const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];

/** «11-noy 2026» (Toshkent vaqti). */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  })
    .formatToParts(d)
    .reduce<Record<string, string>>((acc, p) => ({ ...acc, [p.type]: p.value }), {});
  return `${Number(parts.day)}-${MONTHS[Number(parts.month) - 1]} ${parts.year}`;
}

export const ROLE_LABEL: Record<SchoolStaffRole, string> = {
  DIRECTOR: 'Direktor',
  ADMIN: 'Administrator',
  ACADEMIC_DEPUTY: 'Zavuch',
  HOMEROOM: 'Sinf rahbari',
  PSYCHOLOGIST: 'Psixolog',
  DUTY: 'Navbatchi',
  TEACHER: "O'qituvchi",
  ACCOUNTANT: 'Buxgalter',
};

/** «Namuna maktabi» (TZ P23) izohi — ro'yxat belgisi va maktab varag'ida. */
export const DEMO_SCHOOL_NOTE =
  "Do'kon tekshiruvchilari va namoyish uchun sintetik demo maktab. Har kecha boshlang'ich holatga qaytadi — " +
  "unda qilingan o'zgarishlar saqlanmaydi; hisobotlarga kirmaydi.";

export interface SchoolStatusBadge {
  key: 'demo' | 'suspended';
  label: string;
  variant: 'info' | 'destructive';
  hint?: string;
}

/** Ro'yxat va varaqdagi holat belgilari: «Namuna» (demo) birinchi, keyin «To'xtatilgan». */
export function schoolStatusBadges(school: Pick<AdminSchool, 'isDemo' | 'status'>): SchoolStatusBadge[] {
  return [
    ...(school.isDemo
      ? [{ key: 'demo' as const, label: 'Namuna', variant: 'info' as const, hint: DEMO_SCHOOL_NOTE }]
      : []),
    ...(school.status === 'SUSPENDED'
      ? [{ key: 'suspended' as const, label: "To'xtatilgan", variant: 'destructive' as const }]
      : []),
  ];
}
