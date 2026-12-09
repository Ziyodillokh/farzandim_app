'use client';

import { ArrowRightLeft, Trash2, UserRound } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ErrorState } from '@/components/common/error-state';
import { SectionCard } from '@/components/common/section-card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ServiceError, type SubstitutionView, type TimetableLessonView } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { errorKey } from '@/lib/errors';
import { useRemoveSubstitution, useSubstitutions } from '../hooks';
import { subjectLabel } from '../lib/subject';
import { dayParts } from '../lib/substitutions';
import { SubstitutionForm } from './substitution-form';

type T = ReturnType<typeof useI18n>['t'];

/** «12.10 · Du» — kun.oy va qisqa hafta kuni. */
function dayLabel(t: T, date: string): string {
  const { dayMonth, weekday } = dayParts(date);
  return `${dayMonth} · ${t(`enums.weekdayShort.${weekday}`)}`;
}

function SubstitutionRow({ item, onRemove }: { item: SubstitutionView; onRemove: (item: SubstitutionView) => void }) {
  const { t } = useI18n();
  const { dayMonth, weekday } = dayParts(item.date);
  return (
    <li className="flex items-center gap-3 rounded-xl bg-white/50 px-3 py-2.5 ring-1 ring-inset ring-border/60 dark:bg-white/[0.03]">
      <div className="w-14 shrink-0 text-center">
        <p className="text-sm font-semibold tabular-nums">{dayMonth}</p>
        <p className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">{t(`enums.weekdayShort.${weekday}`)}</p>
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
          <span className="whitespace-nowrap font-medium">{t('timetable.lessonNo', { no: item.periodNo })}</span>
          {item.subject && <span className="whitespace-nowrap text-muted-foreground">· {subjectLabel(t, item.subject)}</span>}
        </p>
        <p className="flex min-w-0 items-center gap-1.5 text-sm">
          <UserRound className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate" title={item.staffName}>
            {item.staffName}
          </span>
        </p>
      </div>
      <Button type="button" variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground hover:text-destructive" aria-label={t('timetable.substitutes.remove')} onClick={() => onRemove(item)}>
        <Trash2 />
      </Button>
    </li>
  );
}

/**
 * «O'rinbosarlar» (TZ U37): tanlangan sinfning bugundan boshlab o'rinbosarlari, olib tashlash (tasdiq bilan) va tayinlash formasi.
 * Faqat `timetable.manage` sinf uchun amal qilganda ko'rsatiladi (sahifa hal qiladi). Tanlov saqlangan jadvaldan — qoralamadan emas.
 */
export function SubstitutionsSection({ classId, className, lessons }: { classId: string; className: string; lessons: readonly TimetableLessonView[] }) {
  const { t } = useI18n();
  const list = useSubstitutions(classId, true);
  const remove = useRemoveSubstitution();
  const [removing, setRemoving] = useState<SubstitutionView | null>(null);
  const items = list.data?.items ?? [];

  const onConfirmRemove = async () => {
    if (!removing) return;
    try {
      await remove.mutateAsync(removing.id);
      toast.success(t('timetable.substitutes.removed'));
    } catch (error) {
      if (error instanceof ServiceError && error.code === 'CONFLICT') {
        toast.error(t('timetable.substitutes.pastKept'));
        void list.refetch();
      } else {
        toast.error(t(errorKey(error)));
      }
    } finally {
      setRemoving(null);
    }
  };

  return (
    <SectionCard className="mt-6" icon={<ArrowRightLeft />} title={t('timetable.substitutes.title')} description={t('timetable.substitutes.hint')}>
      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : !list.data ? (
        <Skeleton className="h-28 rounded-2xl" aria-label={t('timetable.substitutes.loading')} />
      ) : (
        <div className="grid gap-4">
          {items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border/70 px-4 py-5 text-center text-sm text-muted-foreground">{t('timetable.substitutes.empty')}</p>
          ) : (
            <ul aria-label={t('timetable.substitutes.listLabel', { class: className })} className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => (
                <SubstitutionRow key={item.id} item={item} onRemove={setRemoving} />
              ))}
            </ul>
          )}
          <SubstitutionForm classId={classId} lessons={lessons} items={items} staff={list.data.staff} onConflict={() => void list.refetch()} />
        </div>
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setRemoving(null);
        }}
        title={t('timetable.substitutes.removeTitle')}
        description={
          removing
            ? t('timetable.substitutes.removeText', { date: dayLabel(t, removing.date), lesson: t('timetable.lessonNo', { no: removing.periodNo }), name: removing.staffName })
            : undefined
        }
        confirmLabel={t('timetable.substitutes.removeConfirm')}
        destructive
        loading={remove.isPending}
        onConfirm={() => void onConfirmRemove()}
      />
    </SectionCard>
  );
}
