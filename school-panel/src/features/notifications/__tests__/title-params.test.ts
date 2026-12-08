import { describe, expect, it } from 'vitest';

import type { NotificationItem } from '@/data/contracts';
import { translate } from '@/i18n/translate';
import { titleParams } from '../title-params';

const uz = (key: string) => translate('uz', key);
const item = (kind: NotificationItem['kind'], params: NotificationItem['params']) => ({ kind, params });

describe('titleParams', () => {
  it("TEACHER_DATA_ISSUE: xato turi matnga, sinf qavsda (sinf yo'q bo'lsa — hech narsa)", () => {
    const params = titleParams(item('TEACHER_DATA_ISSUE', { name: 'Tosheva Malika', className: '8-B', issue: 'LESSON_MISSING', note: '' }), uz);

    expect(params).toMatchObject({ issue: 'darsi jadvalda yoʻq', where: ' (8-B)' });
    expect(translate('uz', 'notifications.kind.TEACHER_DATA_ISSUE', params)).toBe('Tosheva Malika (8-B): darsi jadvalda yoʻq');
    expect(titleParams(item('TEACHER_DATA_ISSUE', { name: 'A', className: '', issue: 'OTHER' }), uz).where).toBe('');
  });

  it("noma'lum xato turi — «boshqa»; ruscha ham", () => {
    expect(titleParams(item('TEACHER_DATA_ISSUE', { name: 'A', className: '8-B', issue: 'SOMETHING_NEW' }), uz).issue).toBe('maʼlumotlarda xato');
    const ru = titleParams(item('TEACHER_DATA_ISSUE', { name: 'A', className: '8-B', issue: 'ASSIGNMENT_WITHOUT_LESSONS' }), (k) => translate('ru', k));
    expect(ru.issue).toBe('есть нагрузка, но нет уроков в расписании');
  });

  it('STAFF_ANNOUNCEMENT: rahbar e\'loni — kim va sarlavha; shoshilinchi belgilanadi (ruscha ham)', () => {
    const normal = titleParams(item('STAFF_ANNOUNCEMENT', { title: 'Pedagogik kengash', body: '15:00 da', byName: 'Akmal Yusupov', urgent: 0 }), uz);
    expect(translate('uz', 'notifications.kind.STAFF_ANNOUNCEMENT', normal)).toBe("Akmal Yusupov e'loni: «Pedagogik kengash»");
    const urgent = titleParams(item('STAFF_ANNOUNCEMENT', { title: 'Evakuatsiya', body: 'Hozir', byName: 'Akmal Yusupov', urgent: 1 }), uz);
    expect(translate('uz', 'notifications.kind.STAFF_ANNOUNCEMENT', urgent)).toBe("Shoshilinch — Akmal Yusupov e'loni: «Evakuatsiya»");
    const ru = titleParams(item('STAFF_ANNOUNCEMENT', { title: 'Эвакуация', body: '', byName: 'Акмал', urgent: 1 }), (k) => translate('ru', k));
    expect(translate('ru', 'notifications.kind.STAFF_ANNOUNCEMENT', ru)).toBe('Срочно — объявление от Акмал: «Эвакуация»');
  });

  it("boshqa turlarda params o'zgarmaydi", () => {
    const params = { studentName: 'Bek', className: '8-B', time: '10:00' };
    expect(titleParams(item('STUDENT_STEPPED_OUT', params), uz)).toBe(params);
  });
});
