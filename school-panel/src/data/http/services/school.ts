import type { Holiday, NotifyPolicy, School, SchoolPublicPageView, Shift } from '@/data/contracts';
import type { PublicPageInput } from '@/data/schemas/public-page';
import type { schoolService } from '@/data/mock/services/school';
import type { HolidayInput, NotifyPolicyInput, SchoolProfileInput, SchoolZoneInput } from '@/data/schemas/school';
import { http } from '../client';

export const schoolHttp: typeof schoolService = {
  getNotifyPolicy: () => http<NotifyPolicy>('GET', '/school/settings/notifications'),
  updateNotifyPolicy: (input: NotifyPolicyInput) => http<NotifyPolicy>('PUT', '/school/settings/notifications', { body: input }),
  getPublicPage: () => http<SchoolPublicPageView>('GET', '/school/public-page'),
  updatePublicPage: (input: PublicPageInput) => http<SchoolPublicPageView>('PUT', '/school/public-page', { body: input }),
  get: () => http<{ school: School; shifts: Shift[]; holidays: Holiday[] }>('GET', '/school/info'),
  updateProfile: (input: SchoolProfileInput) => http<School>('PUT', '/school/info', { body: input }),
  /** P20c: faqat bayroq — backend profilning qolgan maydonlariga tegmaydi. */
  setPrimaryHomework: (enabled: boolean) => http<School>('PUT', '/school/info', { body: { primaryHomework: enabled } }),
  setLogo: (logo: string | null) => http<School>('PUT', '/school/logo', { body: { logo } }),
  setZone: (input: SchoolZoneInput) => http<School>('PUT', '/school/zone', { body: input }),
  clearZone: () => http<School>('DELETE', '/school/zone'),
  addHoliday: (input: HolidayInput) => http<Holiday>('POST', '/school/holidays', { body: input }),
  removeHoliday: (id: string) => http<void>('DELETE', `/school/holidays/${encodeURIComponent(id)}`),
};
