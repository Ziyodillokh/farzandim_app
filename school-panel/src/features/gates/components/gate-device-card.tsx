'use client';

import { Clock, CloudUpload, KeyRound, MoreHorizontal, Pencil, Router, Trash2 } from 'lucide-react';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { GateDeviceView, GateReaderView } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';
import { gateWarnings, momentPattern } from '../model';
import { GateStateBadge } from './gate-state-badge';

export type GateDeviceActions = {
  onRename: (device: GateDeviceView) => void;
  onNewCode: (device: GateDeviceView) => void;
  onRemove: (device: GateDeviceView) => void;
  /** Shu qurilmaga yangi kod so'ralmoqda (tugma kutish holatida). */
  codeLoadingFor: string | null;
};

const CHIP = 'inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset [&_svg]:size-3.5 [&_svg]:shrink-0';
const LABEL = 'text-2xs font-semibold uppercase tracking-[0.12em] text-muted-foreground';

/** Vaqt: bugun — «HH:mm», boshqa kun — «d MMM, HH:mm»; bo'lmagan bo'lsa «Hali yo'q». */
function useMoment(now: Date): (iso: string | null) => string {
  const { t, formatDate } = useI18n();
  return (iso) => (iso ? formatDate(iso, momentPattern(new Date(iso), now)) : t('gates.never'));
}

function ReaderRow({ reader, now }: { reader: GateReaderView; now: Date }) {
  const { t } = useI18n();
  const moment = useMoment(now);
  const stateText = reader.connected ? t('gates.readerOn') : t('gates.readerOff');
  return (
    <li className="flex min-w-0 items-center gap-2.5 rounded-xl bg-white/50 px-3 py-2 text-sm ring-1 ring-inset ring-border/60 dark:bg-white/[0.03]">
      <span aria-hidden title={stateText} className={cn('h-2 w-2 shrink-0 rounded-full', reader.connected ? 'bg-success' : 'bg-muted-foreground/40')} />
      <span className="min-w-0 flex-1 truncate font-medium" title={reader.label}>
        {reader.label}
      </span>
      {reader.connected ? (
        <span className="sr-only">{stateText}</span>
      ) : (
        <span className="shrink-0 whitespace-nowrap text-xs font-medium text-destructive">{stateText}</span>
      )}
      <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">{reader.lastTapAt ? moment(reader.lastTapAt) : t('gates.noTaps')}</span>
    </li>
  );
}

function ActionsMenu({ device, actions }: { device: GateDeviceView; actions: GateDeviceActions }) {
  const { t } = useI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="shrink-0" aria-label={t('gates.actionsFor', { name: device.name })}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => actions.onRename(device)}>
          <Pencil className="h-4 w-4" />
          {t('gates.actions.rename')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => actions.onNewCode(device)}>
          <KeyRound className="h-4 w-4" />
          {t('gates.actions.newCode')}
        </DropdownMenuItem>
        <DropdownMenuItem className="text-destructive" onClick={() => actions.onRemove(device)}>
          <Trash2 className="h-4 w-4" />
          {t('gates.actions.remove')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Ulanmagan qurilma: kod amal qilish vaqti va yangi kod tugmasi (kod faqat bir marta ko'rsatiladi). */
function PendingBody({ device, actions }: { device: GateDeviceView; actions: GateDeviceActions }) {
  const { t, formatDate } = useI18n();
  return (
    <div className="rounded-xl bg-warning/[0.07] p-3 text-sm ring-1 ring-inset ring-warning/20">
      <p className="leading-snug">{t('gates.pendingText')}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {device.pairCodeExpiresAt ? t('gates.codeUntil', { time: formatDate(device.pairCodeExpiresAt, 'HH:mm') }) : t('gates.codeExpired')}
      </p>
      <Button size="sm" variant="soft" className="mt-3" loading={actions.codeLoadingFor === device.id} onClick={() => actions.onNewCode(device)}>
        {actions.codeLoadingFor !== device.id && <KeyRound />}
        {t('gates.actions.newCode')}
      </Button>
    </div>
  );
}

function PairedBody({ device, now }: { device: GateDeviceView; now: Date }) {
  const { t, tc } = useI18n();
  const moment = useMoment(now);
  const warnings = gateWarnings(device);
  return (
    <>
      {(warnings.queue > 0 || warnings.clockUnsynced) && (
        <div className="flex flex-wrap gap-2">
          {warnings.queue > 0 && (
            <span className={cn(CHIP, 'bg-warning/10 text-warning ring-warning/25')} title={t('gates.queueHint')}>
              <CloudUpload />
              {tc('gates.queue', warnings.queue)}
            </span>
          )}
          {warnings.clockUnsynced && (
            <span className={cn(CHIP, 'bg-destructive/10 text-destructive ring-destructive/20')} title={t('gates.clockUnsyncedHint')}>
              <Clock />
              {t('gates.clockUnsynced')}
            </span>
          )}
        </div>
      )}
      <div>
        <p className={cn(LABEL, 'mb-2')}>{t('gates.readers')}</p>
        {device.readers.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('gates.noReaders')}</p>
        ) : (
          <ul className="grid gap-1.5">
            {device.readers.map((reader) => (
              <ReaderRow key={reader.key} reader={reader} now={now} />
            ))}
          </ul>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="min-w-0">
          <dt className={LABEL}>{t('gates.lastTap')}</dt>
          <dd className="mt-1 whitespace-nowrap font-medium tabular-nums">{moment(device.lastTapAt)}</dd>
        </div>
        <div className="min-w-0">
          <dt className={LABEL}>{t('gates.lastSeen')}</dt>
          <dd className="mt-1 whitespace-nowrap font-medium tabular-nums">{moment(device.lastSeenAt)}</dd>
        </div>
      </dl>
    </>
  );
}

/** Bitta «Parvoz Gate» qurilmasi: holat, o'qigichlar, oxirgi tegish/aloqa, ogohlantirishlar va amallar. */
export function GateDeviceCard({ device, now, actions }: { device: GateDeviceView; now: Date; actions: GateDeviceActions }) {
  const { t, formatDate } = useI18n();
  const headingId = useId();
  const meta = [device.version && `v${device.version}`, device.hostname].filter(Boolean).join(' · ');
  const addedBy = t('gates.addedBy', { name: device.createdByName, date: formatDate(device.createdAt, 'd MMM yyyy') });

  return (
    <Card role="article" aria-labelledby={headingId} className="flex min-w-0 flex-col gap-4 p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/20">
          <Router className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="truncate font-semibold" title={device.name}>
            {device.name}
          </h2>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <GateStateBadge device={device} now={now} />
            {meta && (
              <span className="min-w-0 truncate text-xs text-muted-foreground" title={meta}>
                {meta}
              </span>
            )}
          </div>
        </div>
        <ActionsMenu device={device} actions={actions} />
      </div>

      {device.state === 'PENDING' ? <PendingBody device={device} actions={actions} /> : <PairedBody device={device} now={now} />}

      <p className="mt-auto truncate border-t border-border/50 pt-3 text-xs text-muted-foreground dark:border-white/[0.06]" title={addedBy}>
        {addedBy}
      </p>
    </Card>
  );
}
