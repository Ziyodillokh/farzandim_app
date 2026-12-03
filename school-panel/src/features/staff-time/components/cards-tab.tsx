'use client';

import { Ban, CreditCard, FileSpreadsheet, MoreHorizontal, Plus, Power, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { useCan } from '@/auth/use-session';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable, type Column } from '@/components/common/data-table';
import { ErrorState } from '@/components/common/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { StaffCard } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { formatCardNumber } from '@/lib/card-number';
import { downloadXlsx } from '@/lib/xlsx';
import { useBlockStaffCard, useRemoveStaffCard, useStaffCards, useUnblockStaffCard } from '../hooks';
import { AssignStaffCardDialog } from './assign-staff-card-dialog';
import { StaffBatchSection } from './staff-batch-section';

const STATUS_TONE = { ACTIVE: 'success', LOST: 'warning', BLOCKED: 'destructive' } as const;

/** Xodim kartalari: bosmaxona navbati, ro'yxat (Excel), biriktirish, bloklash / qayta faollashtirish. */
export function CardsTab() {
  const { t, formatDate } = useI18n();
  const can = useCan();
  const canManage = can('staffTime.manage');
  const cards = useStaffCards();
  const block = useBlockStaffCard();
  const unblock = useUnblockStaffCard();
  const remove = useRemoveStaffCard();
  const [assignOpen, setAssignOpen] = useState(false);
  const [removing, setRemoving] = useState<StaffCard | null>(null);
  const list = cards.data ?? [];

  /** Berilgan (faol) kartalar ro'yxati — hisob-kitob va tekshiruv uchun. */
  const downloadRegister = () => {
    const active = list.filter((c) => c.status === 'ACTIVE').sort((a, b) => a.staffName.localeCompare(b.staffName, 'uz'));
    downloadXlsx(t('staffTime.cards.registerFile'), {
      name: t('staffTime.cards.registerSheet'),
      header: ['№', t('staffTime.cards.columns.number'), t('staffTime.export.name'), t('staffTime.export.position'), t('staffTime.cards.columns.issued')],
      rows: active.map((c, i) => [i + 1, formatCardNumber(c.number), c.staffName, c.position, formatDate(c.issuedAt, 'dd.MM.yyyy')]),
      widths: [6, 16, 34, 28, 14],
    });
  };

  const columns: Column<StaffCard>[] = [
    { key: 'number', header: t('staffTime.cards.columns.number'), cell: (c) => <span className="whitespace-nowrap font-mono font-medium tabular-nums">{formatCardNumber(c.number)}</span> },
    {
      key: 'staff',
      header: t('staffTime.cards.columns.staff'),
      cell: (c) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{c.staffName}</p>
          <p className="truncate text-xs text-muted-foreground">{c.position}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: t('staffTime.cards.columns.status'),
      cell: (c) => (
        <Badge variant={STATUS_TONE[c.status]}>
          {c.blockedReason === 'REPLACED' ? t('cards.reasons.REPLACED') : t(`enums.cardStatus.${c.status}`)}
        </Badge>
      ),
    },
    { key: 'issued', header: t('staffTime.cards.columns.issued'), cell: (c) => <span className="tabular-nums">{formatDate(c.issuedAt, 'dd.MM.yyyy')}</span> },
    { key: 'lastTap', header: t('staffTime.cards.columns.lastTap'), cell: (c) => <span className="tabular-nums text-muted-foreground">{c.lastTapAt ? formatDate(c.lastTapAt, 'dd.MM HH:mm') : '—'}</span> },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: '',
            className: 'text-right',
            cell: (c: StaffCard) => (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={t('staff.actions.menu')}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {c.status === 'ACTIVE' ? (
                    <DropdownMenuItem onClick={() => block.mutate({ id: c.id, input: { reason: 'LOST' } })}>
                      <Ban className="h-4 w-4" />
                      {t('staffTime.cards.block')}
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onClick={() => unblock.mutate(c.id)}>
                      <Power className="h-4 w-4" />
                      {t('staffTime.cards.unblock')}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive" onClick={() => setRemoving(c)}>
                    <Trash2 className="h-4 w-4" />
                    {t('staffTime.cards.remove')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ),
          },
        ]
      : []),
  ];

  if (cards.isError) {
    return (
      <Card>
        <ErrorState error={cards.error} onRetry={() => void cards.refetch()} />
      </Card>
    );
  }

  return (
    <>
      {canManage && <StaffBatchSection />}
      <div className="mb-4 flex flex-wrap justify-end gap-2">
        <Button variant="outline" disabled={!list.some((c) => c.status === 'ACTIVE')} onClick={downloadRegister}>
          <FileSpreadsheet />
          {t('staffTime.cards.register')}
        </Button>
        {canManage && (
          <Button onClick={() => setAssignOpen(true)}>
            <Plus />
            {t('staffTime.cards.add')}
          </Button>
        )}
      </div>
      <DataTable
        columns={columns}
        rows={cards.data}
        rowKey={(c) => c.id}
        loading={cards.isLoading}
        emptyTitle={t('staffTime.cards.empty')}
        emptyDescription={t('staffTime.cards.emptyHint')}
        emptyAction={
          canManage ? (
            <Button onClick={() => setAssignOpen(true)}>
              <CreditCard />
              {t('staffTime.cards.add')}
            </Button>
          ) : undefined
        }
      />
      {canManage && <AssignStaffCardDialog open={assignOpen} onOpenChange={setAssignOpen} cards={list} />}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t('staffTime.cards.removeTitle')}
        description={t('staffTime.cards.removeText', { number: removing ? formatCardNumber(removing.number) : '' })}
        confirmLabel={t('staffTime.cards.remove')}
        destructive
        loading={remove.isPending}
        onConfirm={async () => {
          if (!removing) return;
          await remove.mutateAsync(removing.id);
          setRemoving(null);
        }}
      />
    </>
  );
}
