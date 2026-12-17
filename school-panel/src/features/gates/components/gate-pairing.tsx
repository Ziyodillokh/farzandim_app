'use client';

import { CircleCheck, Copy, Loader2, RotateCcw } from 'lucide-react';
import { Fragment, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { GatePairing } from '@/data/contracts';
import { isHttpMode } from '@/data/source';
import { useClockNow } from '@/features/engine/use-clock';
import { useCopy } from '@/features/parents/hooks';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';
import { useGateDeviceWatch, useNewGatePairCode } from '../hooks';
import { gateInstallCommand, gateInstallOrigin, isPairingDone, pairCodeMinutesLeft } from '../model';

/** Qolgan daqiqalar shu oraliqda qayta hisoblanadi. */
const CODE_TICK_MS = 5_000;
const STEPS = ['run', 'tap', 'wait'] as const;

/** Buyruq faqat bo'shliqlarda qatorga bo'linadi (URL va kod butun qoladi). */
function CommandText({ command }: { command: string }) {
  return command.split(' ').map((token, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="whitespace-nowrap">{token}</span>
    </Fragment>
  ));
}

/**
 * Ulash kodi, o'rnatish buyrug'i va 3 qadam. Oyna ochiq turganda qurilma har 5 s da tekshiriladi —
 * shu kod bilan ulanib onlayn bo'lsa «Ulandi ✓».
 */
export function GatePairingPanel({ pairing }: { pairing: GatePairing }) {
  const { t, tc } = useI18n();
  const copy = useCopy();
  const now = useClockNow(CODE_TICK_MS);
  const [current, setCurrent] = useState(pairing);
  const renew = useNewGatePairCode();
  const watch = useGateDeviceWatch(current.device.id);

  if (isPairingDone(watch.data, pairing.device.pairedAt)) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 rounded-2xl bg-success/10 px-5 py-8 text-center ring-1 ring-inset ring-success/25">
        <CircleCheck className="h-10 w-10 text-success" />
        <p className="font-display text-2xl font-semibold text-success">{t('gates.pairing.connected')}</p>
        <p className="max-w-sm text-sm text-muted-foreground">{t('gates.pairing.connectedText', { name: watch.data?.name ?? current.device.name })}</p>
      </div>
    );
  }

  const minutesLeft = pairCodeMinutesLeft(current.pairCodeExpiresAt, now);
  const expired = minutesLeft === 0;
  const origin = gateInstallOrigin(isHttpMode, typeof window === 'undefined' ? null : window.location.origin);
  const command = gateInstallCommand(origin, current.pairCode);

  return (
    <div className="grid gap-4">
      <div className="rounded-2xl bg-primary/[0.06] px-4 py-5 text-center ring-1 ring-inset ring-primary/15">
        <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{t('gates.pairing.code')}</p>
        <p
          data-testid="gate-pair-code"
          className={cn('mt-2 whitespace-nowrap pl-[0.25em] font-mono text-3xl font-bold tracking-[0.25em] sm:text-4xl', expired && 'text-muted-foreground line-through')}
        >
          {current.pairCode}
        </p>
        {expired ? (
          <div className="mt-3 flex flex-col items-center gap-2">
            <p className="text-sm font-medium text-destructive">{t('gates.pairing.expired')}</p>
            <Button size="sm" variant="soft" loading={renew.isPending} onClick={() => renew.mutate(current.device.id, { onSuccess: setCurrent })}>
              {!renew.isPending && <RotateCcw />}
              {t('gates.pairing.newCode')}
            </Button>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">{tc('gates.pairing.validFor', minutesLeft)}</p>
        )}
      </div>

      <div className="min-w-0">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <p className="text-sm font-medium">{t('gates.pairing.command')}</p>
          <Button size="sm" variant="outline" disabled={expired} onClick={() => void copy(command, 'gates.pairing.copied')} aria-label={t('gates.pairing.copyLabel')}>
            <Copy />
            {t('gates.pairing.copy')}
          </Button>
        </div>
        <code
          data-testid="gate-install-command"
          className="block overflow-x-auto rounded-xl bg-foreground/[0.04] px-3 py-2.5 font-mono text-xs leading-relaxed ring-1 ring-inset ring-border/60 dark:bg-white/[0.04]"
        >
          <CommandText command={command} />
        </code>
      </div>

      <ol className="grid gap-2">
        {STEPS.map((step, i) => (
          <li key={step} className="flex items-start gap-3 text-sm">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary ring-1 ring-inset ring-primary/20">
              {i + 1}
            </span>
            <span className="pt-0.5 leading-snug">{t(`gates.pairing.steps.${step}`)}</span>
          </li>
        ))}
      </ol>

      {pairing.device.pairedAt !== null && <p className="text-xs text-muted-foreground">{t('gates.pairing.repairNote')}</p>}
      {!expired && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          {t('gates.pairing.waiting')}
        </p>
      )}
    </div>
  );
}

/** Oyna ichidagi ulash ko'rinishi (qo'shishdan keyin va «Yangi ulash kodi» uchun bir xil). */
export function GatePairingContent({ pairing, onDone }: { pairing: GatePairing; onDone: () => void }) {
  const { t } = useI18n();
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('gates.pairing.title')}</DialogTitle>
        <DialogDescription>{t('gates.pairing.text', { name: pairing.device.name })}</DialogDescription>
      </DialogHeader>
      <GatePairingPanel key={pairing.pairCode} pairing={pairing} />
      <DialogFooter>
        <Button onClick={onDone}>{t('gates.pairing.done')}</Button>
      </DialogFooter>
    </>
  );
}

/** «Yangi ulash kodi» natijasi. */
export function GatePairingDialog({ pairing, open, onOpenChange }: { pairing: GatePairing | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">{pairing && <GatePairingContent pairing={pairing} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}
