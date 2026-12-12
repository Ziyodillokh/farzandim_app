'use client';

import { BookCheck, CalendarX2, MoreHorizontal, Pencil, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';

import type { Column } from '@/components/common/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { IsoDate, TeachingAssignment } from '@/data/contracts';
import { fromIsoDate } from '@/data/mock/calendar';
import { useI18n } from '@/i18n';
import { isTeachingClosed, teachingRowState } from '../subjects';

export type TeachingActions = {
  today: IsoDate;
  onEdit: (row: TeachingAssignment) => void;
  onEnd: (row: TeachingAssignment) => void;
};

const STATE_TONE = { active: 'success', future: 'info', ended: 'secondary', cancelled: 'secondary' } as const;

function RowMenu({ row, actions }: { row: TeachingAssignment; actions: TeachingActions }) {
  const { t } = useI18n();
  const noSubject = row.subject === null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={t('teaching.actions.menuFor', { teacher: row.staffName, className: row.className })}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => actions.onEdit(row)}>
          {noSubject ? <BookCheck className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
          {t(noSubject ? 'teaching.actions.setSubject' : 'teaching.actions.edit')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => actions.onEnd(row)}>
          <CalendarX2 className="h-4 w-4" />
          {t('teaching.actions.end')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Jadval ustunlari: Sinf · Fan · Guruh · O'qituvchi · Boshlangan · Holat (+ amallar; tugagan qatorda yo'q). */
export function useTeachingColumns(actions: TeachingActions): Column<TeachingAssignment>[] {
  const { t, formatDate } = useI18n();
  return useMemo<Column<TeachingAssignment>[]>(() => {
    const date = (iso: IsoDate) => formatDate(fromIsoDate(iso), 'dd.MM.yyyy');
    return [
      { key: 'class', header: t('teaching.columns.class'), cell: (r) => <span className="whitespace-nowrap font-semibold tabular-nums">{r.className}</span> },
      {
        key: 'subject',
        header: t('teaching.columns.subject'),
        cell: (r) =>
          r.subject ? (
            <span className="whitespace-nowrap">{r.subjectName ?? t(`enums.schoolSubject.${r.subject}`)}</span>
          ) : (
            <Badge variant="warning" className="whitespace-nowrap">
              <TriangleAlert className="h-3 w-3" aria-hidden />
              {t('teaching.noSubject')}
            </Badge>
          ),
      },
      {
        key: 'group',
        header: t('teaching.columns.group'),
        cell: (r) => (r.groupName ? <span className="whitespace-nowrap">{r.groupName}</span> : <span className="whitespace-nowrap text-muted-foreground">{t('teaching.wholeClass')}</span>),
      },
      {
        key: 'teacher',
        header: t('teaching.columns.teacher'),
        cell: (r) => (
          <div className="min-w-0">
            <p className="whitespace-nowrap font-medium">{r.staffName}</p>
            {r.staffRole === 'HOMEROOM' && <p className="whitespace-nowrap text-xs text-muted-foreground">{t('teaching.homeroomHint')}</p>}
          </div>
        ),
      },
      { key: 'startsOn', header: t('teaching.columns.startsOn'), cell: (r) => <span className="whitespace-nowrap tabular-nums">{date(r.startsOn)}</span> },
      {
        key: 'status',
        header: t('teaching.columns.status'),
        cell: (r) => {
          const state = teachingRowState(r, actions.today);
          const label =
            state === 'active'
              ? t('teaching.status.active')
              : state === 'future'
                ? t('teaching.status.future', { date: date(r.startsOn) })
                : state === 'cancelled'
                  ? t('teaching.status.cancelled')
                  : t('teaching.status.ended', { date: date(r.endsOn ?? r.startsOn) });
          return (
            <Badge variant={STATE_TONE[state]} className="whitespace-nowrap">
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
              {label}
            </Badge>
          );
        },
      },
      {
        key: 'actions',
        header: <span className="sr-only">{t('teaching.columns.actions')}</span>,
        className: 'w-12 text-right',
        cell: (r) => (isTeachingClosed(teachingRowState(r, actions.today)) ? null : <RowMenu row={r} actions={actions} />),
      },
    ];
  }, [t, formatDate, actions]);
}
