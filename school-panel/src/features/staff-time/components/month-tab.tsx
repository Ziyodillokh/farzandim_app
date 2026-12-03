'use client';

import { ChevronLeft, ChevronRight, FileSpreadsheet } from 'lucide-react';
import { useMemo, useState } from 'react';

import { useCan } from '@/auth/use-session';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import type { IsoDate, StaffDayView, StaffMonth, StaffMonthRow } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';
import { downloadTabel, type TabelText } from '../export';
import { dayCode, decimalHours, type DayCodes } from '../format';
import { useStaffMonth } from '../hooks';
import { CorrectDialog, type CorrectTarget } from './correct-dialog';

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Katak rangi: soat — yashil, kechikkan — sariq, sababli — havorang, kelmagan — qizil, dam olish — kulrang. */
function cellTone(day: StaffDayView | undefined, workday: boolean, past: boolean): string {
  if (!day) return workday && past ? 'bg-destructive/10 text-destructive' : workday ? '' : 'bg-muted/50 text-muted-foreground/50';
  if (day.status === 'EXCUSED') return 'bg-info/10 text-info';
  if (day.status === 'LATE') return 'bg-warning/15 text-warning';
  return 'bg-success/10 text-success';
}

function useTabelText(month: string): TabelText {
  const { t } = useI18n();
  return useMemo(() => {
    const codes: DayCodes = {
      absent: t('staffTime.export.codes.absent'),
      open: t('staffTime.export.codes.open'),
      SICK: t('staffTime.export.codes.SICK'),
      VACATION: t('staffTime.export.codes.VACATION'),
      TRIP: t('staffTime.export.codes.TRIP'),
      OTHER: t('staffTime.export.codes.OTHER'),
    };
    return {
      fileName: t('staffTime.export.fileName', { month }),
      sheet: t('staffTime.export.sheet'),
      daySheet: t('staffTime.export.daySheet'),
      no: t('staffTime.export.no'),
      name: t('staffTime.export.name'),
      position: t('staffTime.export.position'),
      present: t('staffTime.export.present'),
      late: t('staffTime.export.late'),
      lateMinutes: t('staffTime.export.lateMinutes'),
      excused: t('staffTime.export.excused'),
      absent: t('staffTime.export.absent'),
      hours: t('staffTime.export.hours'),
      date: t('staffTime.export.date'),
      in: t('staffTime.export.in'),
      out: t('staffTime.export.out'),
      status: t('staffTime.export.status'),
      note: t('staffTime.export.note'),
      codes,
      legend: t('staffTime.export.legend'),
      statusLabel: (day) =>
        day.status === 'EXCUSED' ? t(`staffTime.excuse.${day.excuse ?? 'OTHER'}`) : day.status === 'LATE' ? t('staffTime.stats.late') : t('staffTime.stats.present'),
    };
  }, [t, month]);
}

/** Oylik tabel: xodim × kun (ish soati / belgi), jami va Excel. Katakni bosish — tuzatish. */
export function MonthTab() {
  const { t, formatDate } = useI18n();
  const can = useCan();
  const canManage = can('staffTime.manage');
  const [month, setMonth] = useState<string | undefined>();
  const [target, setTarget] = useState<CorrectTarget | null>(null);
  const query = useStaffMonth(month);
  const data = query.data;
  const current = data?.month ?? month ?? '';
  const text = useTabelText(current);

  if (query.isError) {
    return (
      <Card>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </Card>
    );
  }

  const thisMonth = data?.today.slice(0, 7);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" aria-label={t('staffTime.month.prev')} onClick={() => current && setMonth(shiftMonth(current, -1))}>
            <ChevronLeft />
          </Button>
          <p className="min-w-40 text-center font-display text-lg font-semibold capitalize">{current ? formatDate(`${current}-01`, 'LLLL yyyy') : ''}</p>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={t('staffTime.month.next')}
            disabled={!current || current === thisMonth}
            onClick={() => current && setMonth(shiftMonth(current, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
        <Button variant="outline" disabled={!data || data.rows.length === 0} onClick={() => data && downloadTabel(data, text)}>
          <FileSpreadsheet />
          {t('staffTime.month.export')}
        </Button>
      </div>
      <Legend />
      {!data ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : data.rows.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">{t('staffTime.month.empty')}</Card>
      ) : (
        <MonthGrid data={data} codes={text.codes} canManage={canManage} onCell={setTarget} />
      )}
      <CorrectDialog target={target} onOpenChange={(open) => !open && setTarget(null)} />
    </>
  );
}

function Legend() {
  const { t } = useI18n();
  const items: Array<[string, string]> = [
    ['bg-success/10 ring-success/30', t('staffTime.month.legend.present')],
    ['bg-warning/15 ring-warning/30', t('staffTime.month.legend.late')],
    ['bg-info/10 ring-info/30', t('staffTime.month.legend.excused')],
    ['bg-destructive/10 ring-destructive/30', t('staffTime.month.legend.absent')],
    ['bg-muted ring-border', t('staffTime.month.legend.off')],
  ];
  return (
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map(([tone, label]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className={cn('h-3 w-3 rounded ring-1 ring-inset', tone)} />
          {label}
        </span>
      ))}
    </div>
  );
}

function MonthGrid({ data, codes, canManage, onCell }: { data: StaffMonth; codes: DayCodes; canManage: boolean; onCell: (target: CorrectTarget) => void }) {
  const { t } = useI18n();
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b bg-muted/40 text-muted-foreground">
              <th className="sticky left-0 z-10 min-w-56 bg-muted/40 px-3 py-2 text-left font-medium backdrop-blur">{t('staffTime.columns.staff')}</th>
              {data.dates.map((d) => (
                <th key={d.date} className={cn('w-10 px-0.5 py-2 text-center font-medium tabular-nums', (d.weekday === 7 || d.holiday) && 'text-muted-foreground/50', d.date === data.today && 'text-primary')}>
                  {Number(d.date.slice(8))}
                </th>
              ))}
              {(['present', 'late', 'excused', 'absent', 'hours'] as const).map((k) => (
                <th key={k} className="px-2 py-2 text-right font-medium">
                  {t(`staffTime.month.totals.${k}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <Row key={row.staffId} row={row} data={data} codes={codes} canManage={canManage} onCell={onCell} />
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Row({ row, data, codes, canManage, onCell }: { row: StaffMonthRow; data: StaffMonth; codes: DayCodes; canManage: boolean; onCell: (target: CorrectTarget) => void }) {
  const { t } = useI18n();
  const workdays = new Set(row.workdays);
  return (
    <tr className="border-b last:border-0 hover:bg-muted/20">
      <td className="sticky left-0 z-10 bg-card px-3 py-1.5">
        <p className="truncate font-medium">{row.fullName}</p>
        <p className="truncate text-2xs text-muted-foreground">{row.position}</p>
      </td>
      {data.dates.map((d) => {
        const day = row.days[d.date];
        const workday = workdays.has(d.date);
        const past = d.date < data.today;
        const editable = canManage && d.date <= data.today;
        const label = dayCode(day, workday && past, codes);
        return (
          <td key={d.date} className="p-0.5 text-center">
            <button
              type="button"
              disabled={!editable}
              title={editable ? t('staffTime.month.cellHint') : undefined}
              onClick={() => onCell({ staffId: row.staffId, fullName: row.fullName, date: d.date as IsoDate, day: day ?? null })}
              className={cn(
                'h-7 w-full min-w-9 rounded-md font-mono text-2xs font-semibold tabular-nums transition',
                cellTone(day, workday, past),
                editable && 'hover:ring-1 hover:ring-primary/40',
              )}
            >
              {label}
            </button>
          </td>
        );
      })}
      <td className="px-2 text-right font-semibold tabular-nums">{row.totals.present}</td>
      <td className="px-2 text-right tabular-nums text-warning">{row.totals.late || ''}</td>
      <td className="px-2 text-right tabular-nums text-info">{row.totals.excused || ''}</td>
      <td className="px-2 text-right tabular-nums text-destructive">{row.totals.absent || ''}</td>
      <td className="px-2 text-right font-semibold tabular-nums">{decimalHours(row.totals.workedMinutes)}</td>
    </tr>
  );
}
