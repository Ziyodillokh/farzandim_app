'use client';

import { Loader2, Pin, UserRound, UserRoundX } from 'lucide-react';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { LessonTeacherInput, TimetableTeacherOption } from '@/data/contracts';
import { useI18n } from '@/i18n';
import type { TeacherCell } from '../lib/lesson-teachers';

const AUTO = '__auto__';
const NONE = '__none__';

/** Tanlovdagi qiymat: qo'lda bog'lanmagan — avtomatik; qo'lda — xodim yoki «o'qituvchisiz» (eskirgan bog'lanish — avtomatik). */
function selectedValue(cell: TeacherCell): string {
  if (!cell.pinned) return AUTO;
  if (cell.teacher?.source === 'PINNED') return cell.teacher.staffId;
  return cell.teacher === null ? NONE : AUTO;
}

function inputOf(value: string): LessonTeacherInput {
  if (value === AUTO) return { mode: 'AUTO' };
  return { mode: 'PINNED', staffId: value === NONE ? null : value };
}

/**
 * «Ilovadagi o'qituvchi» (TZ P16): dars o'qituvchilar ilovasida kimga tushadi. Ko'rish — hammaga; tanlash — `teaching.manage`,
 * faqat saqlangan va qoralamada o'zgarmagan katakda. Tanlov katak tahriridan alohida, darhol saqlanadi.
 */
export function LessonTeacherSection({
  cell,
  teachers,
  canPin,
  isPinning,
  onPin,
}: {
  cell: TeacherCell | undefined;
  teachers: readonly TimetableTeacherOption[];
  canPin: boolean;
  isPinning: boolean;
  onPin: (lessonId: string, input: LessonTeacherInput) => void;
}) {
  const { t } = useI18n();
  if (!cell && !canPin) return null;

  // Maktab fanlari nomi bilan; umumiy «Boshqa» faqat maktab fani bo'lmagan `OTHER` yuklamasi qolsa (eski backend ham shu tarzda).
  const subjectsOf = (option: TimetableTeacherOption) => {
    const customs = option.customSubjects ?? [];
    const builtins = option.subjects.filter((s) => s !== 'OTHER' || customs.length === 0).map((s) => t(`enums.schoolSubject.${s}`));
    return [...builtins, ...customs].join(', ');
  };
  const status = !cell ? null : cell.teacher ? (
    <span className="flex items-center gap-1.5">
      {cell.teacher.source === 'PINNED' ? <Pin className="h-3.5 w-3.5 shrink-0" aria-hidden /> : <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden />}
      <span className="font-medium text-foreground">{cell.teacher.fullName}</span>
      <span>· {t(cell.teacher.source === 'PINNED' ? 'timetable.teacher.sourcePinned' : 'timetable.teacher.sourceAuto')}</span>
    </span>
  ) : (
    <span className="flex items-center gap-1.5 text-warning">
      <UserRoundX className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {t(cell.pinned ? 'timetable.teacher.none' : 'timetable.teacher.unresolved')}
    </span>
  );

  return (
    <section aria-labelledby="tt-teacher-title" className="grid gap-2 border-t border-border/60 pt-4">
      <h3 id="tt-teacher-title" className="text-sm font-semibold">
        {t('timetable.teacher.title')}
      </h3>
      {status && (
        <p className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          <span>{t('timetable.teacher.current')}:</span>
          {status}
        </p>
      )}
      {!cell ? (
        <p className="text-xs text-muted-foreground">{t('timetable.teacher.afterSave')}</p>
      ) : canPin ? (
        <>
          <div className="flex items-center gap-2">
            <Select value={selectedValue(cell)} onValueChange={(value) => onPin(cell.lessonId, inputOf(value))} disabled={isPinning}>
              <SelectTrigger aria-label={t('timetable.teacher.select')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={AUTO}>{t('timetable.teacher.auto')}</SelectItem>
                {teachers.map((option) => (
                  <SelectItem key={option.staffId} value={option.staffId}>
                    {option.fullName}
                    {option.subjects.length > 0 && <span className="text-muted-foreground"> · {subjectsOf(option)}</span>}
                  </SelectItem>
                ))}
                <SelectItem value={NONE}>{t('timetable.teacher.none')}</SelectItem>
              </SelectContent>
            </Select>
            {isPinning && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />}
          </div>
          <p className="text-xs text-muted-foreground">{t(teachers.length === 0 ? 'timetable.teacher.noTeachers' : 'timetable.teacher.hint')}</p>
        </>
      ) : null}
    </section>
  );
}
