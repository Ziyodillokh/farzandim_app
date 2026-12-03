'use client';

import { Download, FileArchive, FileUp, ListPlus, Nfc, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DataTable, type Column } from '@/components/common/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api } from '@/data/api';
import type { StaffCardReservation } from '@/data/contracts';
import { BindStationDialog, type StationItem } from '@/features/cards/components/bind-station-dialog';
import { ImportCardsDialog } from '@/features/cards/components/import-cards-dialog';
import { PrintExportDialog } from '@/features/cards/components/print-export-dialog';
import { useI18n } from '@/i18n';
import { formatCardNumber } from '@/lib/card-number';
import { errorKey } from '@/lib/errors';
import { useBindStaffReservation, useCancelStaffReservation, useImportStaffCards, useStaffCardReservations } from '../hooks';
import { downloadBytes, staffPhotosZip, staffPrintSheet } from '../print';
import { StaffReserveDialog } from './staff-reserve-dialog';

type BatchDialog = 'reserve' | 'print' | 'station' | 'import' | null;

/**
 * Xodim kartalari partiyasi (o'quvchilarnikidek): 1) raqam berish, 2) bosmaxona uchun fayl va rasmlar
 * arxivi, 3) chop etilgan kartalarni ketma-ket tegizib yoki ta'minotchi fayli bilan bog'lash.
 */
export function StaffBatchSection() {
  const { t } = useI18n();
  const reservations = useStaffCardReservations();
  const cancel = useCancelStaffReservation();
  const bind = useBindStaffReservation();
  const importCards = useImportStaffCards();
  const [dialog, setDialog] = useState<BatchDialog>(null);
  const [cancelling, setCancelling] = useState<StaffCardReservation | null>(null);
  const [zipping, setZipping] = useState(false);
  const items = useMemo(() => reservations.data ?? [], [reservations.data]);
  const withPhoto = items.filter((i) => i.hasPhoto).length;
  const closeDialog = (open: boolean) => !open && setDialog(null);

  const stationItems = useMemo<StationItem[]>(
    () => items.map((r) => ({ id: r.id, number: r.number, name: r.staffName, sub: r.position, groupId: r.role, groupName: t(`enums.role.${r.role}`) })),
    [items, t],
  );

  const downloadPhotos = async () => {
    setZipping(true);
    try {
      const { zip, files, skipped } = await staffPhotosZip(await api.staffCardBatches.photos());
      if (files > 0) downloadBytes('xodim-rasmlari.zip', zip, 'application/zip');
      if (skipped.length > 0) {
        const names = skipped.map((n) => items.find((i) => i.number === n)?.staffName ?? formatCardNumber(n));
        toast.warning(t('staffTime.batch.photosSkipped', { count: skipped.length, names: names.join(', ') }));
      }
    } catch (error) {
      toast.error(t(errorKey(error)));
    } finally {
      setZipping(false);
    }
  };

  const columns: Column<StaffCardReservation>[] = [
    {
      key: 'staff',
      header: t('staffTime.cards.columns.staff'),
      cell: (r) => (
        <div className="min-w-0">
          <p className="whitespace-nowrap font-medium">{r.staffName}</p>
          <p className="text-2xs text-muted-foreground">{r.position}</p>
        </div>
      ),
    },
    { key: 'number', header: t('staffTime.cards.columns.number'), cell: (r) => <span className="whitespace-nowrap font-mono font-semibold tabular-nums">{formatCardNumber(r.number)}</span> },
    {
      key: 'photo',
      header: t('staffTime.batch.photo'),
      cell: (r) => (r.hasPhoto ? <Badge variant="success" size="sm">{`${r.number}.jpg`}</Badge> : <span className="text-xs text-muted-foreground">—</span>),
    },
    {
      key: 'actions',
      header: '',
      className: 'w-12 text-right',
      cell: (r) => (
        <Button size="icon" variant="ghost" aria-label={t('cards.batch.cancel')} title={t('cards.batch.cancel')} onClick={() => setCancelling(r)}>
          <X />
        </Button>
      ),
    },
  ];

  return (
    <div className="mb-6">
      <section className="mb-4 rounded-2xl border bg-card p-4 sm:p-5">
        <h2 className="font-display text-lg font-semibold">{t('staffTime.batch.title')}</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t('staffTime.batch.steps')}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={() => setDialog('reserve')}>
            <ListPlus />
            {t('staffTime.batch.reserve')}
          </Button>
          <Button variant="outline" disabled={items.length === 0} onClick={() => setDialog('print')}>
            <Download />
            {t('staffTime.batch.export')}
          </Button>
          <Button variant="outline" disabled={items.length === 0} onClick={() => setDialog('station')}>
            <Nfc />
            {t('staffTime.batch.station')}
          </Button>
          <Button variant="outline" disabled={items.length === 0} onClick={() => setDialog('import')}>
            <FileUp />
            {t('staffTime.batch.import')}
          </Button>
          {items.length > 0 && <span className="ml-auto text-sm font-semibold tabular-nums text-muted-foreground">{t('staffTime.batch.waiting', { count: items.length })}</span>}
        </div>
      </section>

      {items.length > 0 && <DataTable columns={columns} rows={items} rowKey={(r) => r.id} loading={reservations.isLoading} />}

      <StaffReserveDialog open={dialog === 'reserve'} onOpenChange={closeDialog} />
      <PrintExportDialog open={dialog === 'print'} onOpenChange={closeDialog} count={items.length} filePrefix="bosmaxona-xodimlar" build={(issuedOn) => staffPrintSheet(items, issuedOn)}>
        <div className="grid gap-1.5 rounded-xl border bg-muted/40 p-3 text-sm">
          <p className="text-xs text-muted-foreground">{withPhoto > 0 ? t('staffTime.batch.photosHint', { count: withPhoto }) : t('staffTime.batch.photosNone')}</p>
          <Button type="button" variant="outline" size="sm" className="w-fit" disabled={withPhoto === 0} loading={zipping} onClick={() => void downloadPhotos()}>
            <FileArchive />
            {t('staffTime.batch.photos')}
          </Button>
        </div>
      </PrintExportDialog>
      <BindStationDialog
        open={dialog === 'station'}
        onOpenChange={closeDialog}
        items={stationItems}
        groupLabel={t('staffTime.batch.role')}
        allGroupsLabel={t('staffTime.batch.allRoles')}
        onBind={(id, input) => bind.mutateAsync({ id, input }).then((card) => ({ name: card.staffName, number: card.number }))}
      />
      <ImportCardsDialog
        open={dialog === 'import'}
        onOpenChange={closeDialog}
        pending={importCards.isPending}
        onImport={(rows, onDone) => importCards.mutate(rows, { onSuccess: onDone })}
      />
      <ConfirmDialog
        open={Boolean(cancelling)}
        onOpenChange={(open) => !open && setCancelling(null)}
        title={t('cards.batch.cancelTitle')}
        description={cancelling ? t('staffTime.batch.cancelText', { number: formatCardNumber(cancelling.number), name: cancelling.staffName }) : undefined}
        confirmLabel={t('cards.batch.cancel')}
        destructive
        loading={cancel.isPending}
        onConfirm={() => cancelling && cancel.mutate(cancelling.id, { onSuccess: () => setCancelling(null) })}
      />
    </div>
  );
}
