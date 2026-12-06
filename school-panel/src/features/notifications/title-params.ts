import { TEACHER_DATA_ISSUES, type NotificationItem, type TeacherDataIssue } from '@/data/contracts';
import type { TKey } from '@/i18n/translate';

const isDataIssue = (value: unknown): value is TeacherDataIssue => TEACHER_DATA_ISSUES.includes(value as TeacherDataIssue);

/**
 * Sarlavha shabloni uchun params. Backend kodlarni yuboradi (tilga bog'liq emas), matnga shu yerda aylanadi:
 * `TEACHER_DATA_ISSUE` — `issue` kodi → tarjima (noma'lum kod — «boshqa»), `where` — « (sinf)» yoki bo'sh (maktab bo'yicha xabar).
 */
export function titleParams(
  item: Pick<NotificationItem, 'kind' | 'params'>,
  t: (key: TKey) => string,
): NotificationItem['params'] {
  if (item.kind !== 'TEACHER_DATA_ISSUE') return item.params;
  const issue = isDataIssue(item.params.issue) ? item.params.issue : 'OTHER';
  const className = String(item.params.className ?? '').trim();
  return { ...item.params, issue: t(`notifications.dataIssue.${issue}`), where: className ? ` (${className})` : '' };
}
