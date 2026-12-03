import type { AssignedStaffCard, CardImportSummary, StaffCardReservation } from '@/data/contracts';
import type { staffCardBatchService } from '@/data/mock/services/staff-card-batches';
import { http } from '../client';

const BASE = '/school/staff-time';
const id = (v: string) => encodeURIComponent(v);

/** Xodim kartasi partiyasi — backend `StaffTimeController` (reservations, import). */
export const staffCardBatchHttp: typeof staffCardBatchService = {
  list: async () => (await http<{ items: StaffCardReservation[] }>('GET', `${BASE}/reservations`)).items,
  reserve: (staffIds) => http<{ created: number; items: StaffCardReservation[] }>('POST', `${BASE}/reservations`, { body: { staffIds } }),
  cancel: (reservationId) => http<void>('DELETE', `${BASE}/reservations/${id(reservationId)}`),
  bind: (reservationId, input) => http<AssignedStaffCard>('POST', `${BASE}/reservations/${id(reservationId)}/bind`, { body: input }),
  importBindings: (input) => http<CardImportSummary>('POST', `${BASE}/import`, { body: input }),
  photos: async () => (await http<{ items: Array<{ number: string; photo: string }> }>('GET', `${BASE}/reservations/photos`)).items,
};
