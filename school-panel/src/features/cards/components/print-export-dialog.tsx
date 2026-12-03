'use client';

import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/i18n';
import { downloadCsv } from '@/lib/csv';
import { cn } from '@/lib/utils';
import { downloadXlsx } from '@/lib/xlsx';
import { formatIssuedDate, type PrintSheet } from '../batch-csv';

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
 * Bosmaxona ro'yxatini yuklash (o'quvchi va xodim kartalari uchun umumiy): «Berilgan sana» va format
 * (Excel XLSX — standart, yoki CSV) shu yerda tanlanadi. Jadvalni `build` quradi (shablon chaqiruvchida).
 * Sana sahifa ochiq turguncha, format esa brauzerda eslab qolinadi.
 */
export function PrintExportDialog({
  open,
  onOpenChange,
  count,
  build,
  filePrefix = 'bosmaxona',
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  build: (issuedOn: string) => PrintSheet;
  filePrefix?: string;
  /** Qo'shimcha (masalan, xodimlar rasmlari arxivi). */
  children?: React.ReactNode;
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
    const sheet = build(issuedOn);
    const filename = `${filePrefix}-${issuedOn}`;
    if (format === 'csv') {
      downloadCsv(filename, sheet.rows, sheet.header.map((header, i) => ({ header, value: (row: (string | number)[]) => row[i] })));
    } else {
      downloadXlsx(filename, { name: 'Bosmaxona', header: sheet.header, rows: sheet.rows, widths: sheet.widths });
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
          <DialogDescription>{t('cards.batch.printText', { count })}</DialogDescription>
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
        {children}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" disabled={!valid || count === 0} onClick={download}>
            <Download />
            {t('cards.batch.download')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
