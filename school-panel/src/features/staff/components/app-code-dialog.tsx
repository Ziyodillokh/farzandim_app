'use client';

import { Printer, QrCode, TriangleAlert } from 'lucide-react';
import { useCallback, useState } from 'react';
import QRCode from 'react-qr-code';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { AppCodeView, StaffRow } from '@/data/mock/services/staff';
import { PrintOnly } from '@/features/access/components/print-only';
import { useI18n } from '@/i18n';
import { useIssueAppCode } from '../hooks';
import { AppCodePrintCard } from './app-code-print-card';

const QR_SIZE = 184;

/**
 * «Ilovaga ulash» (TZ U01): kod faqat tasdiqdan keyin yaratiladi — yangi kod oldingisini bekor qiladi va ulangan telefonni
 * chiqaradi. Kod faqat shu oynada (va chop etiladigan varaqda) ko'rinadi; oyna yopilgach xotiradan ham o'chadi.
 */
export function AppCodeDialog({ row, onOpenChange }: { row: StaffRow | null; onOpenChange: (open: boolean) => void }) {
  const [issued, setIssued] = useState<AppCodeView | null>(null);
  const close = (open: boolean) => {
    if (!open) setIssued(null);
    onOpenChange(open);
  };
  return (
    <Dialog open={Boolean(row)} onOpenChange={close}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
        {row && (issued ? <Issued issued={issued} onDone={() => close(false)} /> : <Confirm row={row} onIssued={setIssued} onCancel={() => close(false)} />)}
      </DialogContent>
    </Dialog>
  );
}

function Confirm({ row, onIssued, onCancel }: { row: StaffRow; onIssued: (view: AppCodeView) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const issue = useIssueAppCode();
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('staff.app.title')}</DialogTitle>
        <DialogDescription>{t('staff.app.intro', { name: row.fullName })}</DialogDescription>
      </DialogHeader>
      {row.appConnected && (
        <p role="alert" className="flex gap-2 rounded-xl bg-warning/10 p-3 text-sm text-warning ring-1 ring-inset ring-warning/20">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t('staff.app.reconnect')}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{t('staff.app.previous')}</p>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={issue.isPending}>
          {t('common.cancel')}
        </Button>
        <Button type="button" loading={issue.isPending} onClick={() => issue.mutate(row.id, { onSuccess: onIssued })}>
          <QrCode className="h-4 w-4" />
          {t('staff.app.create')}
        </Button>
      </DialogFooter>
    </>
  );
}

function Issued({ issued, onDone }: { issued: AppCodeView; onDone: () => void }) {
  const { t, formatDate } = useI18n();
  const [printJob, setPrintJob] = useState(0);
  const donePrinting = useCallback(() => setPrintJob(0), []);
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('staff.app.title')}</DialogTitle>
        <DialogDescription>{issued.staff.fullName}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div className="mx-auto w-fit rounded-xl bg-white p-3">
          <QRCode value={issued.qrPayload} size={QR_SIZE} level="M" aria-label={t('staff.app.code')} />
        </div>
        <div className="text-center">
          <p className="text-xs text-muted-foreground">{t('staff.app.code')}</p>
          <p data-testid="app-code" className="mt-1 select-all font-mono text-2xl font-semibold tracking-[0.12em]">
            {issued.code}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            <Badge variant={issued.kind === 'RESET' ? 'warning' : 'info'}>{t(issued.kind === 'RESET' ? 'staff.app.kindReset' : 'staff.app.kindFirst')}</Badge>
            <span className="text-xs text-muted-foreground">{t('staff.app.validUntil', { date: formatDate(issued.expiresAt, 'd MMMM, HH:mm') })}</span>
          </div>
        </div>
        <p className="rounded-xl bg-primary/[0.05] p-3 text-xs text-muted-foreground ring-1 ring-inset ring-border/60">{t('staff.app.once')}</p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => setPrintJob((n) => n + 1)}>
          <Printer className="h-4 w-4" />
          {t('staff.app.print')}
        </Button>
        <Button type="button" onClick={onDone}>
          {t('staff.app.done')}
        </Button>
      </DialogFooter>
      <PrintOnly job={printJob} onDone={donePrinting}>
        <AppCodePrintCard issued={issued} />
      </PrintOnly>
    </>
  );
}
