'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { CardReservation } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { downloadCsv } from '@/lib/csv';
import { formatIssuedDate, printRows, printTemplateColumns } from '../batch-csv';

/**
 * Bosmaxona ro'yxatini yuklash: «Berilgan sana» shu yerda tanlanadi va fayldagi har qatorga yoziladi.
 * Tanlangan sana sahifa ochiq turguncha eslab qolinadi (bir nechta partiyani bir sana bilan yuklash uchun).
 */
export function PrintExportDialog({
  open,
  onOpenChange,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: readonly CardReservation[];
}) {
  const { t, formatDate } = useI18n();
  const [issuedOn, setIssuedOn] = useState(() => formatDate(new Date(), 'yyyy-MM-dd'));
  const valid = formatIssuedDate(issuedOn) !== '';

  const download = () => {
    downloadCsv(`bosmaxona-${issuedOn}`, printRows(items), printTemplateColumns(issuedOn));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('cards.batch.printTitle')}</DialogTitle>
          <DialogDescription>{t('cards.batch.printText', { count: items.length })}</DialogDescription>
        </DialogHeader>

        <label className="grid gap-1.5 text-sm font-medium">
          {t('cards.batch.issuedOn')}
          <Input type="date" required value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} className="w-full sm:w-48" />
          <span className="text-xs font-normal text-muted-foreground">{t('cards.batch.issuedOnHint')}</span>
        </label>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" disabled={!valid || items.length === 0} onClick={download}>
            <Download />
            {t('cards.batch.download')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
