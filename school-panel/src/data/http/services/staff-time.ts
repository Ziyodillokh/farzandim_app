import type { AssignedStaffCard, MyStaffMonth, StaffCard, StaffDayBoard, StaffDayView, StaffMonth, UnknownCardTap } from '@/data/contracts';
import type { staffTimeService } from '@/data/mock/services/staff-time';
import { http } from '../client';

const BASE = '/school/staff-time';
const id = (v: string) => encodeURIComponent(v);

/** Xodimlar davomati — backend `StaffTimeController`. */
export const staffTimeHttp: typeof staffTimeService = {
  cards: async () => (await http<{ items: StaffCard[] }>('GET', `${BASE}/cards`)).items,
  unknownTaps: async () => (await http<{ items: UnknownCardTap[] }>('GET', `${BASE}/cards/unknown-taps`)).items,
  assignCard: (input) => http<AssignedStaffCard>('POST', `${BASE}/cards`, { body: input }),
  blockCard: (cardId, input) => http<StaffCard>('POST', `${BASE}/cards/${id(cardId)}/block`, { body: input }),
  unblockCard: (cardId) => http<StaffCard>('POST', `${BASE}/cards/${id(cardId)}/unblock`),
  removeCard: (cardId) => http<void>('DELETE', `${BASE}/cards/${id(cardId)}`),
  day: (date) => http<StaffDayBoard>('GET', `${BASE}/day`, { query: { date } }),
  month: (month) => http<StaffMonth>('GET', `${BASE}/month`, { query: { month } }),
  mine: (month) => http<MyStaffMonth>('GET', `${BASE}/me`, { query: { month } }),
  correct: (staffId, date, input) => http<StaffDayView | null>('PUT', `${BASE}/days/${id(staffId)}/${id(date)}`, { body: input }),
};
