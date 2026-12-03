'use client';

import { useEffect, useState } from 'react';

import { FormField } from '@/components/common/form-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { IsoDate, StaffDayCorrection, StaffDayView, StaffExcuse } from '@/data/contracts';
import { STAFF_EXCUSES, staffDayCorrectSchema } from '@/data/schemas/staff-time';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';
import { useCorrectStaffDay } from '../hooks';

export type CorrectTarget = { staffId: string; fullName: string; date: IsoDate; day: StaffDayView | null };

type Kind = StaffDayCorrection['kind'];
const KINDS: readonly Kind[] = ['TIMES', 'EXCUSED', 'CLEAR'];

/** Qo'lda tuzatish: karta unutilgan kun vaqtlari, sababli kun yoki yozuvni o'chirish (auditga yoziladi). */
export function CorrectDialog({ target, onOpenChange }: { target: CorrectTarget | null; onOpenChange: (open: boolean) => void }) {
  const { t, formatDate } = useI18n();
  const correct = useCorrectStaffDay();
  const [kind, setKind] = useState<Kind>('TIMES');
  const [inAt, setInAt] = useState('');
  const [outAt, setOutAt] = useState('');
  const [excuse, setExcuse] = useState<StaffExcuse>('SICK');
  const [note, setNote] = useState('');
  const [error, setError] = useState<{ field: 'inAt' | 'outAt'; message: string } | null>(null);

  useEffect(() => {
    if (!target) return;
    const day = target.day;
    setKind(day?.status === 'EXCUSED' ? 'EXCUSED' : 'TIMES');
    setInAt(day?.inAt ?? '');
    setOutAt(day?.outAt ?? '');
    setExcuse(day?.excuse ?? 'SICK');
    setNote(day?.note ?? '');
    setError(null);
  }, [target]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!target) return;
    const input: StaffDayCorrection =
      kind === 'CLEAR'
        ? { kind }
        : kind === 'EXCUSED'
          ? { kind, excuse, note: note || undefined }
          : { kind, inAt, outAt: outAt || undefined, note: note || undefined };
    const parsed = staffDayCorrectSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError({ field: issue?.path[0] === 'outAt' ? 'outAt' : 'inAt', message: issue?.message ?? 'errors.form.required' });
      return;
    }
    correct.mutate({ staffId: target.staffId, date: target.date, input }, { onSuccess: () => onOpenChange(false) });
  };

  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('staffTime.correct.title')}</DialogTitle>
          <DialogDescription>{target ? `${target.fullName} · ${formatDate(target.date, 'd MMMM, EEEE')}` : ''}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted/60 p-1" role="radiogroup">
            {KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={cn('rounded-lg px-2 py-1.5 text-xs font-medium transition', kind === k ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}
              >
                {t(`staffTime.correct.kind.${k}`)}
              </button>
            ))}
          </div>

          {kind === 'TIMES' && (
            <div className="grid grid-cols-2 gap-3">
              <FormField label={t('staffTime.correct.inAt')} htmlFor="staff-in" error={error?.field === 'inAt' ? { message: error.message } : undefined}>
                <Input id="staff-in" type="time" value={inAt} onChange={(e) => setInAt(e.target.value)} />
              </FormField>
              <FormField
                label={t('staffTime.correct.outAt')}
                htmlFor="staff-out"
                hint={t('staffTime.correct.outHint')}
                error={error?.field === 'outAt' ? { message: error.message } : undefined}
              >
                <Input id="staff-out" type="time" value={outAt} onChange={(e) => setOutAt(e.target.value)} />
              </FormField>
            </div>
          )}

          {kind === 'EXCUSED' && (
            <FormField label={t('staffTime.correct.excuse')}>
              <Select value={excuse} onValueChange={(v) => setExcuse(v as StaffExcuse)}>
                <SelectTrigger aria-label={t('staffTime.correct.excuse')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STAFF_EXCUSES.map((e) => (
                    <SelectItem key={e} value={e}>
                      {t(`staffTime.excuse.${e}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          )}

          {kind === 'CLEAR' ? (
            <p className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{t('staffTime.correct.clearHint')}</p>
          ) : (
            <FormField label={t('staffTime.correct.note')} htmlFor="staff-note" optional>
              <Input id="staff-note" value={note} maxLength={200} placeholder={t('staffTime.correct.notePlaceholder')} onChange={(e) => setNote(e.target.value)} />
            </FormField>
          )}
          <p className="text-xs text-muted-foreground">{t('staffTime.correct.audit')}</p>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant={kind === 'CLEAR' ? 'destructive' : 'default'} loading={correct.isPending}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
