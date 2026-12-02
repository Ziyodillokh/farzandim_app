'use client';

import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { CardReservation } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { downloadCsv } from '@/lib/csv';
import { cn } from '@/lib/utils';
import { downloadXlsx } from '@/lib/xlsx';
import { formatIssuedDate, printRows, printTemplateColumns } from '../batch-csv';

type PrintFormat = 'xlsx' | 'csv';
const FORMAT_KEY = 'parvoz.cards.printFormat';

const savedFormat = (): PrintFormat => {
  try {
    return window.localStorage.getItem(FORMAT_KEY) === 'csv' ? 'csv' : 'xlsx';
  } catch {
    return 'xlsx';
  }
};

/**
 * Bosmaxona ro'yxatini yuklash: «Berilgan sana» va format (Excel XLSX — standart, yoki CSV) shu yerda
 * tanlanadi. Sana sahifa ochiq turguncha, format esa brauzerda eslab qolinadi.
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
  const [format, setFormat] = useState<PrintFormat>(savedFormat);
  const valid = formatIssuedDate(issuedOn) !== '';

  const choose = (next: PrintFormat) => {
    setFormat(next);
    try {
      window.localStorage.setItem(FORMAT_KEY, next);
    } catch {
      // Saqlab bo'lmasa — faqat shu safar uchun.
    }
  };

  const download = () => {
    const rows = printRows(items);
    const columns = printTemplateColumns(issuedOn);
    const filename = `bosmaxona-${issuedOn}`;
    if (format === 'csv') {
      downloadCsv(filename, rows, columns);
    } else {
      downloadXlsx(filename, {
        name: 'Bosmaxona',
        header: columns.map((c) => c.header),
        rows: rows.map((r) => columns.map((c) => c.value(r))),
        widths: [6, 16, 20, 22, 15],
      });
    }
    onOpenChange(false);
  };

  const formatButton = (value: PrintFormat, Icon: typeof FileText, label: string) => (
    <button
      type="button"
      aria-pressed={format === value}
      onClick={() => choose(value)}
      className={cn(
        'flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
        format === value ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted/60',
      )}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );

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

        <div className="grid gap-1.5 text-sm font-medium">
          {t('cards.batch.format')}
          <div className="flex gap-2" role="group" aria-label={t('cards.batch.format')}>
            {formatButton('xlsx', FileSpreadsheet, 'Excel (.xlsx)')}
            {formatButton('csv', FileText, 'CSV')}
          </div>
        </div>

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
