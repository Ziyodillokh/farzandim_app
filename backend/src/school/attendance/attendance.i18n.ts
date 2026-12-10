// Davomat push matnlari (ota-onaga) — 3 tilda. Til: `FcmService.getUserLang`.
// `{name}` — o'quvchi ismi (tarjima qilinmaydi), `{time}` — "HH:MM".

import { EarlyExitRejectReason } from '@prisma/client';
import { NotifLang } from '../../common/i18n/notification-i18n';

export type AttendancePushKey =
  | 'arrived'
  | 'late'
  | 'left'
  | 'steppedOut'
  | 'returned'
  | 'absent'
  | 'leftEarly'
  | 'earlyExitApproved'
  | 'earlyExitRejected'
  | 'notInClass'
  | 'cardBlocked'
  | 'cardLost';

type Text = Record<NotifLang, string>;

const TEXTS: Record<AttendancePushKey, { title: Text; body: Text }> = {
  arrived: {
    title: { uz: 'Maktabga keldi', ru: 'В школе', en: 'Arrived at school' },
    body: {
      uz: '{name} maktabga {time} da keldi.',
      ru: '{name} в школе, отметка в {time}.',
      en: '{name} arrived at school at {time}.',
    },
  },
  late: {
    title: { uz: 'Kechikib keldi', ru: 'Опоздание', en: 'Late arrival' },
    body: {
      uz: '{name} maktabga {time} da kechikib keldi.',
      ru: '{name} опоздал(а), отметка в {time}.',
      en: '{name} arrived late at school at {time}.',
    },
  },
  left: {
    title: { uz: 'Maktabdan chiqdi', ru: 'Ушёл(ла) из школы', en: 'Left school' },
    body: {
      uz: '{name} maktabdan {time} da chiqdi.',
      ru: '{name} покинул(а) школу в {time}.',
      en: '{name} left school at {time}.',
    },
  },
  steppedOut: {
    title: { uz: 'Dars vaqtida chiqdi', ru: 'Вышел(ла) во время уроков', en: 'Stepped out during school' },
    body: {
      uz: '{name} dars vaqtida maktabdan {time} da chiqdi.',
      ru: '{name} вышел(ла) из школы во время уроков в {time}.',
      en: '{name} stepped out of school at {time} during school hours.',
    },
  },
  returned: {
    title: { uz: 'Maktabga qaytdi', ru: 'Вернулся(лась) в школу', en: 'Back at school' },
    body: {
      uz: '{name} maktabga {time} da qaytdi.',
      ru: '{name} вернулся(лась) в школу в {time}.',
      en: '{name} came back to school at {time}.',
    },
  },
  absent: {
    title: { uz: 'Maktabga kelmadi', ru: 'Нет в школе', en: 'Not at school' },
    body: {
      uz: '{name} bugun maktabga kelmadi.',
      ru: '{name} сегодня не отмечен(а) в школе.',
      en: '{name} has not arrived at school today.',
    },
  },
  leftEarly: {
    title: { uz: 'Erta ketdi', ru: 'Ранний уход', en: 'Left early' },
    body: {
      uz: '{name} maktabdan erta ketdi.',
      ru: '{name} покинул(а) школу раньше времени.',
      en: '{name} left school early.',
    },
  },
  earlyExitApproved: {
    title: { uz: 'Erta ketish tasdiqlandi', ru: 'Ранний уход разрешён', en: 'Early leave approved' },
    body: {
      uz: '{name} uchun erta ketish tasdiqlandi ({time}).',
      ru: '{name}: ранний уход разрешён ({time}).',
      en: 'Early leave for {name} was approved ({time}).',
    },
  },
  // TZ Q03: «darsda yo'q» ziddiyati 15 daqiqada hal bo'lmadi; `{time}` — maktabga kirgan payti.
  notInClass: {
    title: { uz: '1-darsda yo\'q', ru: 'Нет на 1-м уроке', en: 'Not in the first lesson' },
    body: {
      uz: '{name} {time} da maktabga kirgan, 1-darsda yo\'q. Sinf rahbari aniqlamoqda.',
      ru: '{name} пришёл(ла) в школу в {time}, но нет на 1-м уроке. Классный руководитель выясняет.',
      en: '{name} entered school at {time} but is not in the first lesson. The homeroom teacher is checking.',
    },
  },
  earlyExitRejected: {
    title: { uz: 'Erta ketish rad etildi', ru: 'Ранний уход отклонён', en: 'Early leave declined' },
    body: {
      uz: '{name} uchun erta ketish so\'rovi rad etildi.',
      ru: '{name}: запрос на ранний уход отклонён.',
      en: 'The early leave request for {name} was declined.',
    },
  },
  // D15: maktab kartasi bloklandi (panel yoki rahbar telefoni); `{time}` — bloklangan payt.
  cardBlocked: {
    title: { uz: 'Maktab kartasi bloklandi', ru: 'Школьная карта заблокирована', en: 'School card blocked' },
    body: {
      uz: '{name}ning maktab kartasi {time} da bloklandi. Savol bo\'lsa, maktabga murojaat qiling.',
      ru: '{name}: школьная карта заблокирована в {time}. По вопросам обращайтесь в школу.',
      en: "{name}'s school card was blocked at {time}. Please contact the school with any questions.",
    },
  },
  cardLost: {
    title: { uz: 'Maktab kartasi bloklandi', ru: 'Школьная карта заблокирована', en: 'School card blocked' },
    body: {
      uz: '{name}ning maktab kartasi yo\'qolgan deb {time} da bloklandi. Yangi karta — maktabda.',
      ru: '{name}: школьная карта заблокирована как утерянная в {time}. Новую карту выдаст школа.',
      en: "{name}'s school card was blocked as lost at {time}. The school will issue a new card.",
    },
  },
};

/** Erta ketishni rad etish sababi — ota-ona pushining ikkinchi qatori (TZ U32). */
const REJECT_REASON_TEXT: Record<EarlyExitRejectReason, Record<NotifLang, string>> = {
  PICKUP_UNVERIFIED: {
    uz: 'Olib ketuvchini tasdiqlab bo\'lmadi. Iltimos, sinf rahbari bilan bog\'laning.',
    ru: 'Не удалось подтвердить, кто заберёт ребёнка. Свяжитесь с классным руководителем.',
    en: 'We could not verify who is picking up. Please contact the homeroom teacher.',
  },
  CALL_SCHOOL: {
    uz: 'Iltimos, sinf rahbari bilan bog\'laning.',
    ru: 'Пожалуйста, свяжитесь с классным руководителем.',
    en: 'Please contact the homeroom teacher.',
  },
  IMPORTANT_LESSON: {
    uz: 'Bugun muhim dars yoki nazorat ishi bor.',
    ru: 'Сегодня важный урок или контрольная работа.',
    en: 'There is an important lesson or test today.',
  },
  TIME_UNSUITABLE: {
    uz: 'Ko\'rsatilgan vaqt to\'g\'ri kelmaydi — boshqa vaqtni so\'rang.',
    ru: 'Указанное время не подходит — запросите другое время.',
    en: 'The requested time does not work — please ask for another time.',
  },
};

export function earlyExitRejectText(lang: NotifLang, reason: EarlyExitRejectReason): string {
  return REJECT_REASON_TEXT[reason][lang];
}

function fill(template: string, params: Record<string, string>): string {
  return Object.entries(params).reduce((s, [k, v]) => s.split(`{${k}}`).join(v), template);
}

export function attendancePushText(
  lang: NotifLang,
  key: AttendancePushKey,
  params: { name: string; time: string },
): { title: string; body: string } {
  const text = TEXTS[key];
  return { title: fill(text.title[lang], params), body: fill(text.body[lang], params) };
}
