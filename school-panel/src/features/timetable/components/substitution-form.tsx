'use client';

import { UserRoundPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ServiceError, type SubstitutionStaffOption, type SubstitutionView, type TimetableLessonView } from '@/data/contracts';
import { addDays } from '@/data/mock/calendar';
import { clockToday } from '@/data/mock/clock';
import { SUBSTITUTION_DAYS_AHEAD, substitutionInputSchema } from '@/data/schemas/timetable';
import { useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';
import { useAddSubstitution } from '../hooks';
import { subjectLabel } from '../lib/subject';
import { lessonsOnDate, type SubstitutionField, substitutionFieldError, takenPeriods } from '../lib/substitutions';

type Draft = { date: string; periodNo: string; staffId: string };
type FieldErrors = Partial<Record<SubstitutionField, string>>;

const isField = (value: unknown): value is SubstitutionField => value === 'date' || value === 'periodNo' || value === 'staffId';

/**
 * «O'rinbosar tayinlash»: sana (bugundan 60 kungacha), shu kunning saqlangan jadvaldagi darsi (o'rinbosari borlari — band) va
 * xodim. Servisning maydon xatolari (`date: errors.substitution.*`) maydon ostida, takror (409) — toast va ro'yxat yangilanadi.
 */
export function SubstitutionForm({
  classId,
  lessons,
  items,
  staff,
  onConflict,
}: {
  classId: string;
  lessons: readonly TimetableLessonView[];
  items: readonly SubstitutionView[];
  staff: readonly SubstitutionStaffOption[];
  onConflict: () => void;
}) {
  const { t } = useI18n();
  const add = useAddSubstitution();
  const today = clockToday();
  const [draft, setDraft] = useState<Draft>({ date: today, periodNo: '', staffId: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const dayLessons = useMemo(() => lessonsOnDate(lessons, draft.date), [lessons, draft.date]);
  const taken = useMemo(() => takenPeriods(items, draft.date), [items, draft.date]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    // Sana o'zgarsa — boshqa kunning darsi tanlangan bo'lib qolmasin.
    setDraft((d) => ({ ...d, [key]: value, ...(key === 'date' && { periodNo: '' }) }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = substitutionInputSchema.safeParse({ ...draft, classId, periodNo: draft.periodNo ? Number(draft.periodNo) : undefined });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) if (isField(issue.path[0])) next[issue.path[0]] ??= issue.message;
      setErrors(next);
      return;
    }
    try {
      await add.mutateAsync(parsed.data);
      toast.success(t('timetable.substitutes.assigned'));
      setDraft((d) => ({ ...d, periodNo: '', staffId: '' }));
      setErrors({});
    } catch (error) {
      const field = substitutionFieldError(error);
      if (field) {
        setErrors({ [field.field]: field.key });
      } else if (error instanceof ServiceError && error.code === 'CONFLICT') {
        toast.error(t('timetable.substitutes.duplicate'));
        onConflict();
      } else {
        toast.error(t(errorKey(error)));
      }
    }
  };

  const error = (field: SubstitutionField) => (errors[field] ? { message: errors[field] } : undefined);
  const lessonHint = !draft.date ? t('timetable.substitutes.pickDateFirst') : dayLessons.length === 0 ? t('timetable.substitutes.noLessonsOnDay') : undefined;

  return (
    <form
      onSubmit={(event) => void submit(event)}
      noValidate
      className="grid gap-4 border-t border-border/60 pt-4 sm:grid-cols-2 lg:grid-cols-[11rem_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-start"
    >
      <FormField label={t('timetable.substitutes.date')} htmlFor="sub-date" error={error('date')}>
        <Input
          id="sub-date"
          type="date"
          min={today}
          max={addDays(today, SUBSTITUTION_DAYS_AHEAD)}
          value={draft.date}
          aria-invalid={Boolean(errors.date) || undefined}
          onChange={(e) => set('date', e.target.value)}
        />
      </FormField>
      <FormField label={t('timetable.substitutes.lesson')} error={error('periodNo')} hint={lessonHint}>
        <Select value={draft.periodNo} onValueChange={(v) => set('periodNo', v)} disabled={dayLessons.length === 0}>
          <SelectTrigger aria-label={t('timetable.substitutes.lesson')} aria-invalid={Boolean(errors.periodNo) || undefined}>
            <SelectValue placeholder={t('timetable.substitutes.lessonPlaceholder')} />
          </SelectTrigger>
          <SelectContent className="max-h-80">
            {dayLessons.map((l) => (
              <SelectItem key={l.periodNo} value={String(l.periodNo)} disabled={taken.has(l.periodNo)}>
                <span className="whitespace-nowrap">{t('timetable.lessonNo', { no: l.periodNo })}</span>
                <span className="whitespace-nowrap text-muted-foreground"> · {subjectLabel(t, l.subject)}</span>
                {taken.has(l.periodNo) && <span className="whitespace-nowrap text-muted-foreground"> · {t('timetable.substitutes.taken')}</span>}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label={t('timetable.substitutes.staff')} error={error('staffId')} hint={staff.length === 0 ? t('timetable.substitutes.noStaff') : undefined}>
        <Select value={draft.staffId} onValueChange={(v) => set('staffId', v)} disabled={staff.length === 0}>
          <SelectTrigger aria-label={t('timetable.substitutes.staff')} aria-invalid={Boolean(errors.staffId) || undefined}>
            <SelectValue placeholder={t('timetable.substitutes.staffPlaceholder')} />
          </SelectTrigger>
          <SelectContent className="max-h-80">
            {staff.map((s) => (
              <SelectItem key={s.staffId} value={s.staffId}>
                <span className="whitespace-nowrap">{s.fullName}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <Button type="submit" className="sm:col-span-2 sm:justify-self-end lg:col-span-1 lg:mt-5" loading={add.isPending}>
        <UserRoundPlus />
        {t('timetable.substitutes.submit')}
      </Button>
    </form>
  );
}
