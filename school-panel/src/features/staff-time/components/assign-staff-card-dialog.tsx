'use client';

import { useQuery } from '@tanstack/react-query';
import { Nfc } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api } from '@/data/api';
import type { StaffCard } from '@/data/contracts';
import { normalizeReaderUid } from '@/data/schemas/cards';
import { staffCardAssignSchema } from '@/data/schemas/staff-time';
import { useCardWedge } from '@/features/cards/card-wedge';
import { type CardRead, useNfcReader } from '@/features/cards/nfc';
import { useI18n } from '@/i18n';
import { useAssignStaffCard } from '../hooks';

type FieldErrors = { staffId?: string; uid?: string };

/** Xodimga karta: NFC'li telefonda tegizib, USB o'qigich bilan yoki seriya raqamini qo'lda kiritib. */
export function AssignStaffCardDialog({ open, onOpenChange, cards }: { open: boolean; onOpenChange: (open: boolean) => void; cards: readonly StaffCard[] }) {
  const { t } = useI18n();
  const assign = useAssignStaffCard();
  const staff = useQuery({ queryKey: ['staff', 'options', 'all'], queryFn: () => api.staff.options(), enabled: open });
  const [staffId, setStaffId] = useState('');
  const [uid, setUid] = useState('');
  const [url, setUrl] = useState<string | undefined>();
  const [errors, setErrors] = useState<FieldErrors>({});
  const nfc = useNfcReader((read: CardRead) => {
    setUid(read.uid ?? '');
    setUrl(read.url);
    setErrors((e) => ({ ...e, uid: undefined }));
  });
  const { stop } = nfc;
  useCardWedge((cardUid) => {
    setUid(cardUid);
    setUrl(undefined);
    setErrors((e) => ({ ...e, uid: undefined }));
  }, open);

  useEffect(() => {
    if (open) return;
    stop();
    setStaffId('');
    setUid('');
    setUrl(undefined);
    setErrors({});
  }, [open, stop]);

  /** Kartasizlar tepada (asosiy holat — yangi karta berish). */
  const options = useMemo(() => {
    const withCard = new Set(cards.filter((c) => c.status === 'ACTIVE').map((c) => c.staffId));
    return [...(staff.data ?? [])].sort((a, b) => Number(withCard.has(a.id)) - Number(withCard.has(b.id))).map((s) => ({ ...s, hasCard: withCard.has(s.id) }));
  }, [staff.data, cards]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = staffCardAssignSchema.safeParse({ staffId, uid: uid || undefined, url });
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) next[issue.path[0] as keyof FieldErrors] ??= issue.message;
      setErrors(next);
      return;
    }
    const cardUid = parsed.data.uid ? (normalizeReaderUid(parsed.data.uid) ?? parsed.data.uid) : undefined;
    assign.mutate({ ...parsed.data, uid: cardUid }, { onSuccess: () => onOpenChange(false) });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('staffTime.cards.dialogTitle')}</DialogTitle>
          <DialogDescription>{t('staffTime.cards.dialogText')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <FormField label={t('staffTime.cards.staff')} error={errors.staffId ? { message: 'errors.form.required' } : undefined}>
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger aria-label={t('staffTime.cards.staff')}>
                <SelectValue placeholder={t('staffTime.cards.staffPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {options.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.fullName} · {t(`enums.role.${s.role}`)}
                    {s.hasCard ? ' ✓' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          {nfc.state !== 'unsupported' && (
            <Button type="button" variant={nfc.state === 'scanning' ? 'soft' : 'outline'} onClick={() => void nfc.start()} loading={nfc.state === 'starting'}>
              <Nfc />
              {t('cards.dialog.read')}
            </Button>
          )}

          <FormField label={t('cards.dialog.uid')} htmlFor="staff-card-uid" error={errors.uid ? { message: errors.uid } : undefined} hint={t('cards.dialog.uidHint')}>
            <Input
              id="staff-card-uid"
              value={uid}
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              placeholder="04:A1:B2:C3:D4:E5:F6"
              onChange={(e) => {
                setUid(e.target.value);
                setUrl(undefined);
              }}
            />
          </FormField>
          <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">{t('cards.dialog.numberAuto')}</p>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={assign.isPending}>
              {t('cards.dialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
