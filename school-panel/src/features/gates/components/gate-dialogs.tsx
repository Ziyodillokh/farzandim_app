'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { GateDeviceView, GatePairing } from '@/data/contracts';
import { gateNameSchema, type GateNameInput } from '@/data/schemas/gates';
import { useI18n } from '@/i18n';
import { useCreateGate, useRenameGate } from '../hooks';
import { GateNameField } from './gate-name-field';
import { GatePairingContent } from './gate-pairing';

/**
 * «Qurilma qo'shish»: nom → muvaffaqiyatda shu oynaning o'zida ulash kodi va buyruq. Har ochilishda yangi nusxa
 * (`key`) — yopilish animatsiyasida kod ko'rinishi saqlanadi.
 */
export function AddGateDialog({ open, onOpenChange, suggestedName }: { open: boolean; onOpenChange: (open: boolean) => void; suggestedName: string }) {
  const { t } = useI18n();
  const create = useCreateGate();
  const [pairing, setPairing] = useState<GatePairing | null>(null);
  const form = useForm<GateNameInput>({ resolver: zodResolver(gateNameSchema), defaultValues: { name: suggestedName } });
  const submit = form.handleSubmit((values) => create.mutate(values, { onSuccess: setPairing }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {pairing ? (
          <GatePairingContent pairing={pairing} onDone={() => onOpenChange(false)} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t('gates.form.addTitle')}</DialogTitle>
              <DialogDescription>{t('gates.form.addText')}</DialogDescription>
            </DialogHeader>
            <form onSubmit={submit} className="grid gap-4" noValidate>
              <GateNameField id="gate-add-name" registration={form.register('name')} error={form.formState.errors.name} />
              <DialogFooter className="mt-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  {t('common.cancel')}
                </Button>
                <Button type="submit" loading={create.isPending}>
                  {t('gates.form.create')}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** «Nomini o'zgartirish». */
export function RenameGateDialog({ device, open, onOpenChange }: { device: GateDeviceView | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useI18n();
  const rename = useRenameGate();
  const form = useForm<GateNameInput>({ resolver: zodResolver(gateNameSchema), defaultValues: { name: device?.name ?? '' } });
  const deviceName = device?.name ?? '';

  useEffect(() => {
    if (open) form.reset({ name: deviceName });
  }, [open, deviceName, form]);

  const submit = form.handleSubmit((values) => {
    if (device) rename.mutate({ id: device.id, input: values }, { onSuccess: () => onOpenChange(false) });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('gates.form.renameTitle')}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <GateNameField id="gate-rename-name" registration={form.register('name')} error={form.formState.errors.name} />
          <DialogFooter className="mt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={rename.isPending}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
