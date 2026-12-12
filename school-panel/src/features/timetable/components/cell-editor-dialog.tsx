'use client';

import { type FormEvent, useMemo, useState } from 'react';

import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { BellPeriod, TeachingAssignment, TimetableTeacherOption, TimetableWeekday } from '@/data/contracts';
import { TIMETABLE_ROOM_MAX } from '@/data/schemas/timetable';
import { SubjectSelect } from '@/features/teaching/components/subject-select';
import { useCustomSubjects } from '@/features/teaching/hooks';
import { choiceOfTimetableText, type SubjectChoice, timetableTextOfChoice } from '@/features/teaching/subject-choice';
import { useI18n } from '@/i18n';
import { type CellValue, cellKey, type Grid, isCellEmpty, validateCell } from '../lib/grid';
import type { TeacherCell } from '../lib/lesson-teachers';
import { type TeacherStaff, teacherChoices } from '../lib/teacher-options';
import { TeacherSelect } from './teacher-select';

export type CellTarget = { weekday: TimetableWeekday; period: BellPeriod };

/** O'qituvchi tanlovi uchun ma'lumot (sahifadan). */
export type CellTeachers = {
  /** Saqlangan va qoralamada o'zgarmagan katakning server bo'yicha o'qituvchisi (avtomatik aniqlangani ham). */
  resolved: TeacherCell | undefined;
  /** Sinfda faol yuklamasi bor o'qituvchilar. */
  classTeachers: readonly TimetableTeacherOption[];
  /** `teaching.manage`: maktabning barcha o'qituvchilari va ochiq yuklamalari (tanlangan o'qituvchi yuklamaga o'zi qo'shiladi). */
  staff?: readonly TeacherStaff[];
  assignments?: readonly TeachingAssignment[];
  /** Haftaning qoralamasi — boshqa kataklarda shu fanga tanlangan o'qituvchi taklif qilinadi. */
  draft: Grid;
};

/**
 * Bitta katakni tahrirlash: fan (lug'at fani, maktab fani yoki «Yangi fan qo'shish»), o'qituvchi, xona. Fan tanlangach,
 * o'qituvchilar ro'yxatining boshida shu fanni o'qitadiganlar turadi; sinfda shu fan o'qituvchisi bitta bo'lsa — o'zi tanlanadi.
 * Hammasi bo'sh qoldirilsa — katak tozalanadi. Faqat `onApply` jadval qoralamasini o'zgartiradi (saqlash — sahifada).
 */
export function CellEditorDialog({
  target,
  value,
  teachers,
  canAssign,
  onApply,
  onClose,
}: {
  target: CellTarget;
  value: CellValue | undefined;
  teachers: CellTeachers;
  /** `teaching.manage`: tanlangan o'qituvchi saqlanganda dars yuklamasiga qo'shiladi (izoh shu haqda). */
  canAssign: boolean;
  onApply: (next: CellValue | null) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const customs = useCustomSubjects();
  // `undefined` — fan hali o'zgartirilmagan: katak matni maktab fanlari ro'yxati yuklangach ham to'g'ri tanib olinsin.
  const [picked, setPicked] = useState<SubjectChoice | null | undefined>(undefined);
  const subject = picked !== undefined ? picked : choiceOfTimetableText(value?.subject ?? '', customs.data ?? []);
  // `undefined` — o'qituvchi qo'lda tanlanmagan (fan o'zgarsa ham qaytadan shu holatga tushadi).
  const [teacherPick, setTeacherPick] = useState<{ staffId: string; fullName: string } | undefined>(undefined);
  const [room, setRoom] = useState(value?.room ?? '');
  const [showErrors, setShowErrors] = useState(false);

  const key = cellKey(target.weekday, target.period.no);
  const choices = useMemo(
    () =>
      teacherChoices({
        subject,
        classTeachers: teachers.classTeachers,
        staff: teachers.staff,
        assignments: teachers.assignments,
        draft: teachers.draft,
        editingKey: key,
        customs: customs.data ?? [],
      }),
    [subject, teachers, key, customs.data],
  );

  // Ko'rsatiladigan o'qituvchi: qo'lda tanlangani; fan o'zgargan bo'lsa — taklif; aks holda saqlangani (yoki avtomatik aniqlangani),
  // u ham bo'lmasa — taklif. Saqlangan qiymat o'zgarmasa, katak ham o'zgarmaydi (avtomatik o'qituvchi qo'lda bog'lanib qolmaydi).
  const storedId = value?.teacherStaffId ?? '';
  const resolvedId = teachers.resolved?.teacher?.staffId ?? '';
  const shownInitial = storedId || resolvedId;
  const subjectChanged = picked !== undefined;
  const teacherId = teacherPick?.staffId ?? (subjectChanged ? (choices.preselect ?? '') : shownInitial || (choices.preselect ?? ''));
  const keepStored = teacherPick === undefined && !subjectChanged && teacherId === shownInitial;
  const nameOf = (staffId: string) =>
    [...choices.suggested, ...choices.others].find((o) => o.staffId === staffId)?.fullName ??
    (teachers.resolved?.teacher?.staffId === staffId ? teachers.resolved.teacher.fullName : undefined) ??
    (storedId === staffId ? value?.teacherName : undefined) ??
    '';

  const next: CellValue = {
    subject: timetableTextOfChoice(subject),
    room: room.trim(),
    ...(keepStored
      ? { teacherStaffId: storedId, teacherName: value?.teacherName ?? '' }
      : { teacherStaffId: teacherId, teacherName: teacherPick?.fullName ?? (teacherId ? nameOf(teacherId) : '') }),
  };
  const error = validateCell(next);
  const subjectError = showErrors && error && (error === 'subjectRequired' || error === 'subjectTooLong') ? t(`timetable.errors.${error}`) : undefined;
  const roomError = showErrors && error === 'roomTooLong' ? t('timetable.errors.roomTooLong') : undefined;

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
            <SubjectSelect
              value={subject}
              onChange={(choice) => {
                setPicked(choice);
                setTeacherPick(undefined);
              }}
              invalid={Boolean(subjectError)}
            />
          </FormField>
          <FormField
            label={t('timetable.editor.teacher')}
            htmlFor="tt-teacher"
            hint={t(canAssign ? 'timetable.editor.teacherHintAssign' : 'timetable.editor.teacherHintClass')}
          >
            <TeacherSelect
              id="tt-teacher"
              value={teacherId}
              currentName={nameOf(teacherId)}
              choices={choices}
              onChange={(staffId, fullName) => setTeacherPick({ staffId, fullName })}
            />
          </FormField>
          <FormField label={t('timetable.editor.room')} htmlFor="tt-room" error={roomError ? { message: roomError } : undefined} optional className="sm:max-w-[50%]">
            <Input id="tt-room" value={room} maxLength={TIMETABLE_ROOM_MAX} placeholder={t('timetable.editor.roomPlaceholder')} onChange={(e) => setRoom(e.target.value)} />
          </FormField>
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
