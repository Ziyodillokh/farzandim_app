import type { Id, IsoDateTime, Paginated } from './common';
import type { GuardianRelation } from './people';

/**
 * Ota-onalar xabarlari (Parvoz Parents → "Maktab bilan bog'lanish"). Xodim FAQAT o'ziga yozilgan
 * yozishmalarni ko'radi — direktor ham boshqalarnikini ko'rmaydi (backend `staff-threads.service.ts`). Yagona istisno —
 * «Rahbariyatga bildirish» (TZ U16, U55): adresat bitta suhbatni direktor bilan ulashadi (`leader-escalations.ts`).
 */
export const PARENT_TOPICS = [
  'ABSENCE',
  'EARLY_PICKUP',
  'HOMEWORK',
  'PROGRESS',
  'MEETING',
  'BEHAVIOR',
  'WELLBEING',
  'BULLYING',
  'ADVICE',
  'PAYMENT',
  'DOCUMENT',
  'SUGGESTION',
  'PROBLEM',
  'THANKS',
  'EXTRA_LESSON',
  'OTHER',
] as const;
export type ParentTopic = (typeof PARENT_TOPICS)[number];

export type ParentThreadStatus = 'OPEN' | 'RESOLVED';
export type ParentAuthor = 'PARENT' | 'STAFF';

export type ParentMessage = {
  id: Id;
  author: ParentAuthor;
  topic: ParentTopic | null;
  body: string;
  createdAt: IsoDateTime;
  /** Qarshi tomon o'qiganmi. */
  seen: boolean;
  /** Xodim xabarini adresatdan boshqa xodim (direktor — «Rahbariyatga bildirish») yozgan bo'lsa, uning ismi; aks holda `null`. */
  byName: string | null;
};

export type ParentThreadBase = {
  id: Id;
  status: ParentThreadStatus;
  guardian: { id: Id; fullName: string; relation: GuardianRelation };
  student: { id: Id; name: string; className: string };
  lastAuthor: ParentAuthor;
  lastMessageAt: IsoDateTime;
  /** Adresat o'qimagan xabarlar: ota-ona xabarlari va rahbariyat javoblari. */
  unread: number;
  /** «Rahbariyatga bildirilgan» vaqti; bildirilmagan — `null`. */
  escalatedAt: IsoDateTime | null;
  createdAt: IsoDateTime;
};

export type ParentThreadRow = ParentThreadBase & {
  preview: { author: ParentAuthor; text: string; at: IsoDateTime } | null;
};

export type ParentThreadDetail = ParentThreadBase & {
  parentReadAt: IsoDateTime | null;
  messages: ParentMessage[];
};

export type InboxCounts = { unread: number; open: number };
export type InboxStatusFilter = ParentThreadStatus | 'ALL';
export type InboxFilter = { status: InboxStatusFilter; search?: string };
export type InboxPage = Paginated<ParentThreadRow> & { counts: InboxCounts };

/** Rahbariyatga bildirilgan suhbat adresati (ustoz). */
export type EscalationTeacher = { id: Id; fullName: string };

/** Direktor ko'rinishi: adresatning o'qilmaganlari ko'rsatilmaydi — adresat kimligi ko'rsatiladi. */
export type EscalatedThreadRow = Omit<ParentThreadRow, 'unread'> & { teacher: EscalationTeacher };
export type EscalatedThreadDetail = Omit<ParentThreadDetail, 'unread'> & { teacher: EscalationTeacher };
/**
 * `search` — o'quvchi, sinf, adresat ustoz yoki ota-ona ismi bo'yicha (normallashtirilgandan keyin bo'sh yoki ≥ 2 belgi;
 * 1 belgi — VALIDATION). `counts.open` qidiruvga bog'liq emas.
 */
export type EscalationsFilter = { status: InboxStatusFilter; page?: number; limit?: number; search?: string };
export type EscalationsPage = Paginated<EscalatedThreadRow> & { counts: { open: number } };

/** Javob uzunligi (backend `STAFF_REPLY_MAX`). */
export const PARENT_REPLY_MAX = 2000;
