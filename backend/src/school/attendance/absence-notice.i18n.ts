// «Sababli» ariza qarori — ota-onaga push matni (uning tilida). Rad etish sababi pushga yozilmaydi (qulf ekrani) —
// ilovadagi holat tarixida ko'rinadi.

import { NotifLang } from '../../common/i18n/notification-i18n';

type Decision = 'CONFIRMED' | 'REJECTED';
type Text = Record<NotifLang, string>;

const TEXTS: Record<Decision, { title: Text; body: Text }> = {
  CONFIRMED: {
    title: { uz: 'Sababli deb tasdiqlandi', ru: 'Уважительная причина подтверждена', en: 'Absence excused' },
    body: {
      uz: '{name}: {dates} — sababli deb belgilandi.',
      ru: '{name}: {dates} — отсутствие отмечено как уважительное.',
      en: '{name}: {dates} marked as an excused absence.',
    },
  },
  REJECTED: {
    title: { uz: 'Sababli ariza rad etildi', ru: 'Заявление об отсутствии отклонено', en: 'Absence notice declined' },
    body: {
      uz: '{name}: {dates} uchun ariza rad etildi. Sababi — ilovada.',
      ru: '{name}: заявление на {dates} отклонено. Причина — в приложении.',
      en: '{name}: the notice for {dates} was declined. See the reason in the app.',
    },
  },
};

/** `2026-10-20` → `20.10`; oraliq — `20.10–22.10`. */
export function absenceDatesLabel(fromDate: string, toDate: string): string {
  const short = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;
  return fromDate === toDate ? short(fromDate) : `${short(fromDate)}–${short(toDate)}`;
}

export function absenceDecisionPushText(
  lang: NotifLang,
  decision: Decision,
  params: { name: string; dates: string },
): { title: string; body: string } {
  const text = TEXTS[decision];
  return {
    title: text.title[lang],
    body: text.body[lang].split('{name}').join(params.name).split('{dates}').join(params.dates),
  };
}
