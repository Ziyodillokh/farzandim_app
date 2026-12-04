import type { Id, IsoDateTime } from './common';

export type AuditModule =
  | 'AUTH'
  | 'SCHOOL'
  | 'CLASSES'
  | 'STUDENTS'
  | 'GUARDIANS'
  | 'STAFF'
  | 'ATTENDANCE'
  | 'SCHOOL_MODE'
  | 'MESSAGES'
  | 'REMINDERS'
  | 'PAYMENTS'
  | 'CARE'
  | 'LEARNING'
  | 'ASSESSMENTS'
  | 'SETTINGS';

export type AuditLog = {
  id: Id;
  at: IsoDateTime;
  /** Bola / ota-ona ilovasi nomidagi amallarda (`student.linkRequested`, `guardian.linked` …) `null` — faqat `actorName` bor. */
  actorId: Id | null;
  actorName: string;
  module: AuditModule;
  action: string; // "student.create"
  entityId: Id | null;
  summary: string;
  /** Tarjima uchun parametrlar (`audit.actions.<action>`), bo'lmasa `summary` ko'rsatiladi. */
  params?: Record<string, string | number>;
  /** Qayerdan: panel, «Parvoz Ustoz» ilovasi yoki tizim (haqiqiy rejim; eski yozuvlarda yo'q). */
  channel?: AuditChannel;
  before: unknown;
  after: unknown;
};

export type AuditChannel = 'PANEL' | 'MOBILE' | 'SYSTEM';
