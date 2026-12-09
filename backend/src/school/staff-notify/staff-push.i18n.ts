// Xodim pushi matnlari (TZ U43): faqat TOIFA va SINF, o'qituvchi tilida — qulf ekranida ism ham, xabar matni ham yo'q.
// Androidda har toifaga bitta kanal (o'qituvchi telefon sozlamasida toifani alohida o'chira oladi).

import { PushPayload } from '../../common/fcm/fcm.service';
import { NotifLang } from '../../common/i18n/notification-i18n';

/** Push toifalari. Yangi toifa — shu ro'yxatga va `LABELS` ga (P19–P21 ishlab chiqaruvchilari). */
export const STAFF_PUSH_KINDS = [
  'PARENT_MESSAGE',
  'EARLY_EXIT',
  'ATTENDANCE_CONFLICT',
  'HOMEWORK_SUBMITTED',
  'STEPPED_OUT',
  'ANNOUNCEMENT',
  'THREAD_ESCALATED',
  'ABSENCE_NOTICE',
  'ROLLCALL',
] as const;
export type StaffPushKind = (typeof STAFF_PUSH_KINDS)[number];

/** Ilovadagi push turi: ilova `data.kind` bo'yicha tegishli ekranni ochadi. */
export const STAFF_PUSH_TYPE = 'STAFF_PUSH';
export const STAFF_DIGEST_TYPE = 'STAFF_DIGEST';

const LABELS: Record<StaffPushKind, Record<NotifLang, string>> = {
  PARENT_MESSAGE: { uz: 'Ota-onadan yangi xabar', ru: 'Новое сообщение от родителя', en: 'New message from a parent' },
  EARLY_EXIT: { uz: 'Erta ketish so‘rovi', ru: 'Запрос на ранний уход', en: 'Early leave request' },
  ATTENDANCE_CONFLICT: { uz: 'Davomatda nomuvofiqlik', ru: 'Расхождение в посещаемости', en: 'Attendance mismatch' },
  HOMEWORK_SUBMITTED: { uz: 'Tekshirish uchun uy ishi', ru: 'Домашняя работа на проверку', en: 'Homework to review' },
  // Dars vaqtida maktabdan chiqdi (TZ U31, NEXT_BREAK) — qaytsa, kutayotgan push bekor qilinadi.
  STEPPED_OUT: { uz: 'Dars vaqtida maktabdan chiqish', ru: 'Выход из школы во время уроков', en: 'Left school during lessons' },
  // Rahbar e'loni xodimlarga (TZ U56): sukut — NEXT_BREAK, «Shoshilinch» — NOW; matn qulf ekranida yo'q, faqat lentada.
  ANNOUNCEMENT: { uz: "Maktab e'loni", ru: 'Объявление школы', en: 'School announcement' },
  // Ustoz ota-ona suhbatini direktor bilan ulashdi (TZ U16, U55) — direktorga.
  THREAD_ESCALATED: { uz: 'Rahbariyatga bildirilgan suhbat', ru: 'Переписка передана руководству', en: 'Conversation shared with leadership' },
  // Ota-ona «Sababli» ariza yubordi (TZ U35) — sinf rahbariga, NOW (dars boshlanishidan oldin ko'rsin).
  ABSENCE_NOTICE: { uz: '«Sababli» ariza', ru: 'Заявление об уважительной причине', en: 'Absence notice' },
  // 1-dars yo'qlamasi (TZ U37, NOW): dars boshida oluvchiga, +10 da eslatma; tasdiqlansa yoki oyna yopilsa — navbatdan olinadi.
  ROLLCALL: { uz: '1-dars yo‘qlamasi', ru: 'Перекличка на 1-м уроке', en: 'First-lesson roll call' },
};

const DIGEST_TITLE: Record<NotifLang, string> = { uz: 'Ertalabki yig‘ma', ru: 'Утренняя сводка', en: 'Morning digest' };

const countText = (count: number, lang: NotifLang) => (lang === 'uz' ? `${count} ta` : `×${count}`);

export const isStaffPushKind = (value: string): value is StaffPushKind => (STAFF_PUSH_KINDS as readonly string[]).includes(value);

const labelOf = (kind: string, lang: NotifLang) => (isStaffPushKind(kind) ? LABELS[kind][lang] : kind);

/** Bitta element: sarlavha — toifa, matn — sinf va (birlashtirilgan bo'lsa) soni. */
export function staffPushPayload(
  item: { kind: string; count: number; data: Record<string, string> },
  className: string | null,
  lang: NotifLang,
): PushPayload {
  const body = [className, item.count > 1 ? countText(item.count, lang) : null].filter(Boolean).join(' · ');
  return {
    title: labelOf(item.kind, lang),
    body,
    androidChannelId: `ustoz_${item.kind.toLowerCase()}`,
    data: { ...item.data, type: STAFF_PUSH_TYPE, kind: item.kind, count: String(item.count) },
  };
}

/** Toifa tartibi — ro'yxatdagidek (noma'lumi oxirida): yig'ma matni har safar bir xil. */
const kindRank = (kind: string) => {
  const index = (STAFF_PUSH_KINDS as readonly string[]).indexOf(kind);
  return index === -1 ? STAFF_PUSH_KINDS.length : index;
};

/** Ertalabki yig'ma: toifalar bo'yicha soni («Ota-onadan yangi xabar: 3 · Erta ketish so'rovi: 1»). */
export function staffDigestPayload(counts: ReadonlyMap<string, number>, lang: NotifLang): PushPayload {
  const body = [...counts]
    .sort(([a], [b]) => kindRank(a) - kindRank(b) || a.localeCompare(b))
    .map(([kind, n]) => `${labelOf(kind, lang)}: ${n}`)
    .join(' · ');
  return { title: DIGEST_TITLE[lang], body, androidChannelId: 'ustoz_digest', data: { type: STAFF_DIGEST_TYPE } };
}
