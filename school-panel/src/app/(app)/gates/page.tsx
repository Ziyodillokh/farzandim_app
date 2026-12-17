'use client';

import { Plus, Router } from 'lucide-react';
import { useState } from 'react';

import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { GATE_DEVICE_LIMIT, type GateDeviceView, type GatePairing } from '@/data/contracts';
import { useClockNow } from '@/features/engine/use-clock';
import { AddGateDialog, RenameGateDialog } from '@/features/gates/components/gate-dialogs';
import { type GateDeviceActions, GateDeviceCard } from '@/features/gates/components/gate-device-card';
import { GatePairingDialog } from '@/features/gates/components/gate-pairing';
import { GatesIntro } from '@/features/gates/components/gates-intro';
import { useDialogTarget, useGateDevices, useNewGatePairCode, useRemoveGate } from '@/features/gates/hooks';
import { suggestGateName } from '@/features/gates/model';
import { useI18n } from '@/i18n';

/** «Aloqa yo'q · N daqiqa» va vaqtlar shu oraliqda qayta hisoblanadi (ro'yxat ham 15 s da yangilanadi). */
const CLOCK_TICK_MS = 15_000;
const SKELETONS = [0, 1] as const;

/** «Kirish nuqtalari»: karta o'qigichlar ulangan doim yoniq «Parvoz Gate» qurilmalari (direktor va administrator). */
export default function GatesPage() {
  const { t } = useI18n();
  const devices = useGateDevices();
  const now = useClockNow(CLOCK_TICK_MS);
  const [add, setAdd] = useState({ open: false, session: 0 });
  const renaming = useDialogTarget<GateDeviceView>();
  const removing = useDialogTarget<GateDeviceView>();
  const pairing = useDialogTarget<GatePairing>();
  const newCode = useNewGatePairCode();
  const remove = useRemoveGate();

  const list = devices.data ?? [];
  const atLimit = list.length >= GATE_DEVICE_LIMIT;
  const suggestedName = suggestGateName(
    list.map((d) => d.name),
    t('gates.defaultName'),
    (n) => t('gates.nextName', { n }),
  );
  const openAdd = () => setAdd((s) => ({ open: true, session: s.session + 1 }));
  const actions: GateDeviceActions = {
    onRename: renaming.show,
    onNewCode: (device) => newCode.mutate(device.id, { onSuccess: pairing.show }),
    onRemove: removing.show,
    codeLoadingFor: newCode.isPending ? (newCode.variables ?? null) : null,
  };
  const addButton = (
    <Button onClick={openAdd} disabled={atLimit || devices.isLoading}>
      <Plus />
      {t('gates.add')}
    </Button>
  );

  return (
    <>
      <PageHeader title={t('gates.title')} subtitle={t('gates.subtitle')} actions={addButton} />
      <GatesIntro />
      {atLimit && <p className="mb-4 text-sm text-muted-foreground">{t('gates.limit', { max: GATE_DEVICE_LIMIT })}</p>}

      {devices.error && !devices.data ? (
        <ErrorState error={devices.error} onRetry={() => void devices.refetch()} />
      ) : devices.isLoading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {SKELETONS.map((i) => (
            <Skeleton key={i} className="h-64 rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={<Router />} title={t('gates.empty')} description={t('gates.emptyText')} action={addButton} />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((device) => (
            <GateDeviceCard key={device.id} device={device} now={now} actions={actions} />
          ))}
        </div>
      )}

      <AddGateDialog key={add.session} open={add.open} onOpenChange={(open) => setAdd((s) => ({ ...s, open }))} suggestedName={suggestedName} />
      <RenameGateDialog device={renaming.target} open={renaming.open} onOpenChange={(open) => !open && renaming.close()} />
      <GatePairingDialog pairing={pairing.target} open={pairing.open} onOpenChange={(open) => !open && pairing.close()} />
      <ConfirmDialog
        open={removing.open}
        onOpenChange={(open) => !open && removing.close()}
        title={t('gates.removeTitle')}
        description={removing.target ? t('gates.removeText', { name: removing.target.name }) : undefined}
        confirmLabel={t('gates.actions.remove')}
        destructive
        loading={remove.isPending}
        onConfirm={() => removing.target && remove.mutate(removing.target.id, { onSuccess: removing.close })}
      />
    </>
  );
}
