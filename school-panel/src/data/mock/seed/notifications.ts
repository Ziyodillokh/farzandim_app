import type { CareRequest, RoleKey, Staff, StaffNotification } from '@/data/contracts';

/**
 * Seed bildirishnomalari: faollashtirilgan xavfsizlik protokoli uchun signal.
 * Signal ichida ism, sinf yoki murojaat matni YO'Q — faqat "e'tibor kerak" fakti.
 */
export function buildNotifications(careRequests: readonly CareRequest[]): StaffNotification[] {
  return careRequests
    .filter((r) => r.protocolActivated)
    .map((r) => ({
      id: `ntf-safety-${r.id}`,
      kind: 'SAFETY_SIGNAL' as const,
      at: r.createdAt,
      roles: ['DIRECTOR', 'DUTY'],
      classIds: null,
      params: {},
      subject: null,
      href: null,
    }));
}

const ALL_ROLES: RoleKey[] = ['DIRECTOR', 'ADMIN', 'HOMEROOM', 'PSYCHOLOGIST', 'DUTY', 'TEACHER', 'ACCOUNTANT', 'ACADEMIC_DEPUTY'];

/**
 * Demo: direktorning xodimlarga e'loni («Parvoz Ustoz» rahbar rejimidan, TZ U56) — barcha faol xodimlarga, yuboruvchidan
 * tashqari; sinfsiz. Panelda yuborib bo'lmaydi (faqat telefondan), shuning uchun lentada ko'rinishi uchun tayyor yozuv.
 */
export function buildStaffAnnouncements(staff: readonly Staff[], baseIso: string): StaffNotification[] {
  const director = staff.find((s) => s.role === 'DIRECTOR');
  if (!director) return [];
  return [
    {
      id: 'ntf-staff-announcement-1',
      kind: 'STAFF_ANNOUNCEMENT',
      at: `${baseIso}T07:40:00`,
      roles: ALL_ROLES,
      staffIds: staff.filter((s) => s.active && s.id !== director.id).map((s) => s.id),
      classIds: null,
      params: { title: 'Pedagogik kengash', body: 'Bugun soat 15:00 da, majlislar zalida. Choraklik natijalar muhokamasi.', byName: director.fullName, urgent: 0 },
      subject: null,
      href: null,
    },
  ];
}
