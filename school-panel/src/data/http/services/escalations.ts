import type { EscalatedThreadDetail, EscalationsPage } from '@/data/contracts';
import type { escalationsService } from '@/data/mock/services/escalations';
import { http } from '../client';

type Escalations = typeof escalationsService;
const BASE = '/school/leader/escalations';
const id = (v: string) => encodeURIComponent(v);

/** Backend `/api/school/leader/escalations/*` (faqat direktor, TZ U55) — javob shakli panel kontrakti bilan bir xil. */
export const escalationsHttp: Escalations = {
  list: (filter = { status: 'OPEN' }) =>
    http<EscalationsPage>('GET', BASE, { query: { status: filter.status, page: filter.page, limit: filter.limit, search: filter.search } }),
  get: (threadId) => http<EscalatedThreadDetail>('GET', `${BASE}/${id(threadId)}`),
  reply: (threadId, body, clientMessageId) => http<EscalatedThreadDetail>('POST', `${BASE}/${id(threadId)}/messages`, { body: { body, clientMessageId } }),
  resolve: (threadId) => http<EscalatedThreadDetail>('POST', `${BASE}/${id(threadId)}/resolve`),
};
