'use client';

import { CalendarOff, Clock4, DoorOpen, UserCheck, UserX } from 'lucide-react';
import { useMemo, useState } from 'react';

import { useCan } from '@/auth/use-session';
import { DataTable, type Column } from '@/components/common/data-table';
import { ErrorState } from '@/components/common/error-state';
import { StaffAvatar } from '@/components/common/staff-avatar';
import { StatCard } from '@/components/common/stat-card';
import { FilterSelect, SearchInput, Toolbar } from '@/components/common/toolbar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { IsoDate, StaffDayItem, StaffDayState } from '@/data/contracts';
import { DateNav } from '@/features/attendance/components/date-nav';
import { useI18n } from '@/i18n';
import { formatCardNumber } from '@/lib/card-number';
import { STATE_TONE, hoursLabel, lateBadge } from '../format';
import { useStaffDay } from '../hooks';
import { CorrectDialog, type CorrectTarget } from './correct-dialog';

const STATES: readonly StaffDayState[] = ['IN', 'LEFT', 'ABSENT', 'EXCUSED', 'WAITING', 'OFF', 'NO_CARD'];

/** Kunlik holat: kim keldi (vaqti, kechikishi), kim ichkarida, kim ketdi, kim kelmadi. */
export function DayTab() {
  const { t, formatNumber } = useI18n();
  const can = useCan();
  const canManage = can('staffTime.manage');
  const [date, setDate] = useState<IsoDate | undefined>();
  const [search, setSearch] = useState('');
  const [state, setState] = useState<StaffDayState | 'LATE' | undefined>();
  const [target, setTarget] = useState<CorrectTarget | null>(null);
  const board = useStaffDay(date);
  const b = board.data;

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (b?.items ?? []).filter(
      (i) =>
        (!q || `${i.fullName} ${i.position}`.toLowerCase().includes(q)) &&
        (!state || (state === 'LATE' ? i.day?.status === 'LATE' : i.state === state)),
    );
  }, [b, search, state]);

  const columns: Column<StaffDayItem>[] = [
    {
      key: 'staff',
      header: t('staffTime.columns.staff'),
      cell: (r) => (
        <div className="flex min-w-0 items-center gap-3">
          <StaffAvatar staffId={r.staffId} name={r.fullName} portrait={r.portrait ?? undefined} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium">{r.fullName}</p>
            <p className="truncate text-xs text-muted-foreground">{r.position}</p>
          </div>
        </div>
      ),
    },
    { key: 'expected', header: t('staffTime.columns.expected'), cell: (r) => <span className="font-mono tabular-nums text-muted-foreground">{r.expectedAt ?? '—'}</span> },
    {
      key: 'in',
      header: t('staffTime.columns.in'),
      cell: (r) =>
        r.day?.inAt ? (
          <span className="flex items-center gap-2">
            <span className="font-mono font-medium tabular-nums">{r.day.inAt}</span>
            {r.day.lateMinutes > 0 && <Badge variant="warning" size="sm" className="whitespace-nowrap">{lateBadge(r.day.lateMinutes, t)}</Badge>}
            {r.day.source === 'MANUAL' && <Badge variant="outline" size="sm">{t('staffTime.manual')}</Badge>}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    { key: 'out', header: t('staffTime.columns.out'), cell: (r) => <span className="font-mono tabular-nums">{r.day?.outAt && !r.day.inside ? r.day.outAt : '—'}</span> },
    {
      key: 'worked',
      header: t('staffTime.columns.worked'),
      cell: (r) => <span className="font-mono tabular-nums">{r.day?.workedMinutes != null ? hoursLabel(r.day.workedMinutes) : '—'}</span>,
    },
    {
      key: 'state',
      header: t('staffTime.columns.state'),
      cell: (r) => (
        <Badge variant={STATE_TONE[r.state]}>
          {r.state === 'EXCUSED' && r.day?.excuse ? t(`staffTime.excuse.${r.day.excuse}`) : t(`staffTime.state.${r.state}`)}
        </Badge>
      ),
    },
    {
      key: 'card',
      header: t('staffTime.columns.card'),
      cell: (r) => (r.card ? <span className="whitespace-nowrap font-mono text-xs tabular-nums">{formatCardNumber(r.card.number)}</span> : <span className="text-xs text-muted-foreground">{t('staffTime.noCard')}</span>),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: '',
            className: 'text-right',
            cell: (r: StaffDayItem) => (
              <Button variant="ghost" size="sm" onClick={() => setTarget({ staffId: r.staffId, fullName: r.fullName, date: b?.date ?? '', day: r.day })}>
                {t('staffTime.correct.action')}
              </Button>
            ),
          },
        ]
      : []),
  ];

  if (board.isError) {
    return (
      <Card>
        <ErrorState error={board.error} onRetry={() => void board.refetch()} />
      </Card>
    );
  }

  const s = b?.summary;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {b && <DateNav value={b.date} today={b.today} onChange={(d) => setDate(d === b.today ? undefined : d)} canHistory />}
        {b && <p className="max-w-xl text-xs text-muted-foreground">{t('staffTime.rule', { minutes: b.leadMinutes })}</p>}
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard icon={<UserCheck />} tone="success" label={t('staffTime.stats.present')} value={formatNumber(s?.present ?? 0)} hint={s ? t('staffTime.stats.presentHint', { total: s.total }) : undefined} loading={board.isLoading} onClick={() => setState(state === 'IN' ? undefined : 'IN')} />
        <StatCard icon={<Clock4 />} tone="warning" label={t('staffTime.stats.late')} value={formatNumber(s?.late ?? 0)} loading={board.isLoading} active={state === 'LATE'} onClick={() => setState(state === 'LATE' ? undefined : 'LATE')} />
        <StatCard icon={<DoorOpen />} tone="info" label={t('staffTime.stats.inside')} value={formatNumber(s?.inside ?? 0)} loading={board.isLoading} active={state === 'IN'} onClick={() => setState(state === 'IN' ? undefined : 'IN')} />
        <StatCard icon={<UserX />} tone="destructive" label={t('staffTime.stats.absent')} value={formatNumber(s?.absent ?? 0)} loading={board.isLoading} active={state === 'ABSENT'} onClick={() => setState(state === 'ABSENT' ? undefined : 'ABSENT')} />
        <StatCard icon={<CalendarOff />} tone="muted" label={t('staffTime.stats.excused')} value={formatNumber(s?.excused ?? 0)} loading={board.isLoading} active={state === 'EXCUSED'} onClick={() => setState(state === 'EXCUSED' ? undefined : 'EXCUSED')} />
      </div>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder={t('staffTime.search')} />
        <FilterSelect
          value={state}
          onChange={(v) => setState(v as StaffDayState | 'LATE' | undefined)}
          options={[...STATES.map((v) => ({ value: v, label: t(`staffTime.state.${v}`) })), { value: 'LATE', label: t('staffTime.stats.late') }]}
          allLabel={`${t('staffTime.filter')}: ${t('common.all')}`}
          className="sm:w-48"
        />
      </Toolbar>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.staffId}
        loading={board.isLoading}
        emptyTitle={t('staffTime.empty')}
        skeletonRows={10}
      />
      <CorrectDialog target={target} onOpenChange={(open) => !open && setTarget(null)} />
    </>
  );
}
