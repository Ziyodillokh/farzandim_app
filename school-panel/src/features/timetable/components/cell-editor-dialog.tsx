'use client';

import { type FormEvent, useState } from 'react';

import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { BellPeriod, LessonTeacherInput, TimetableTeacherOption, TimetableWeekday } from '@/data/contracts';
import { TIMETABLE_ROOM_MAX, TIMETABLE_TEACHER_MAX } from '@/data/schemas/timetable';
import { SubjectSelect } from '@/features/teaching/components/subject-select';
import { useCustomSubjects } from '@/features/teaching/hooks';
import { choiceOfTimetableText, type SubjectChoice, timetableTextOfChoice } from '@/features/teaching/subject-choice';
import { useI18n } from '@/i18n';
import { type CellValue, isCellEmpty, validateCell } from '../lib/grid';
import type { TeacherCell } from '../lib/lesson-teachers';
import { LessonTeacherSection } from './lesson-teacher-section';

export type CellTarget = { weekday: TimetableWeekday; period: BellPeriod };

/** «Ilovadagi o'qituvchi» bo'limi uchun (darhol saqlanadi, qoralamaga tegmaydi). */
export type CellTeacherProps = {
  cell: TeacherCell | undefined;
  teachers: readonly TimetableTeacherOption[];
  canPin: boolean;
  isPinning: boolean;
  onPin: (lessonId: string, input: LessonTeacherInput) => void;
};

/**
 * Bitta katakni tahrirlash: fan (lug'atdagi fan, maktab fani yoki ro'yxat oxiridagi «Yangi fan qo'shish»), xona, o'qituvchi.
 * Fan katakka matn bo'lib yoziladi (`timetableTextOfChoice`); ro'yxatda yo'q eski matn tanlov sifatida saqlanib turadi.
 * Hammasi bo'sh qoldirilsa — katak tozalanadi. Faqat `onApply` jadval qoralamasini o'zgartiradi.
 * Pastda — «Ilovadagi o'qituvchi» (`appTeacher`): u alohida, darhol saqlanadi.
 */
export function CellEditorDialog({
  target,
  value,
  appTeacher,
  onApply,
  onClose,
}: {
  target: CellTarget;
  value: CellValue | undefined;
  appTeacher: CellTeacherProps;
  onApply: (next: CellValue | null) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const customs = useCustomSubjects();
  // `undefined` — fan hali o'zgartirilmagan: katak matni maktab fanlari ro'yxati yuklangach ham to'g'ri tanib olinsin.
  const [picked, setPicked] = useState<SubjectChoice | null | undefined>(undefined);
  const subject = picked !== undefined ? picked : choiceOfTimetableText(value?.subject ?? '', customs.data ?? []);
  const [room, setRoom] = useState(value?.room ?? '');
  const [teacher, setTeacher] = useState(value?.teacherName ?? '');
  const [showErrors, setShowErrors] = useState(false);

  const next: CellValue = { subject: timetableTextOfChoice(subject), room: room.trim(), teacherName: teacher.trim() };
  const error = validateCell(next);
  const subjectError = showErrors && error && (error === 'subjectRequired' || error === 'subjectTooLong') ? t(`timetable.errors.${error}`) : undefined;
  const roomError = showErrors && error === 'roomTooLong' ? t('timetable.errors.roomTooLong') : undefined;
  const teacherError = showErrors && error === 'teacherTooLong' ? t('timetable.errors.teacherTooLong') : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (error) {
      setShowErrors(true);
      return;
    }
    onApply(isCellEmpty(next) ? null : next);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('timetable.editor.title', { weekday: t(`enums.weekday.${target.weekday}`), no: target.period.no })}</DialogTitle>
          <DialogDescription>{t('timetable.editor.description', { start: target.period.start, end: target.period.end })}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <FormField label={t('timetable.editor.subject')} error={subjectError ? { message: subjectError } : undefined}>
            <SubjectSelect value={subject} onChange={setPicked} invalid={Boolean(subjectError)} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t('timetable.editor.room')} htmlFor="tt-room" error={roomError ? { message: roomError } : undefined} optional>
              <Input id="tt-room" value={room} maxLength={TIMETABLE_ROOM_MAX} placeholder={t('timetable.editor.roomPlaceholder')} onChange={(e) => setRoom(e.target.value)} />
            </FormField>
            <FormField label={t('timetable.editor.teacher')} htmlFor="tt-teacher" error={teacherError ? { message: teacherError } : undefined} optional>
              <Input
                id="tt-teacher"
                value={teacher}
                maxLength={TIMETABLE_TEACHER_MAX}
                placeholder={t('timetable.editor.teacherPlaceholder')}
                onChange={(e) => setTeacher(e.target.value)}
              />
            </FormField>
          </div>
          <LessonTeacherSection {...appTeacher} />
          <DialogFooter className="mt-2 gap-2 sm:justify-between">
            <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" disabled={!value} onClick={() => onApply(null)}>
              {t('timetable.editor.clear')}
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={onClose}>
                {t('common.cancel')}
              </Button>
              <Button type="submit">{t('timetable.editor.apply')}</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
