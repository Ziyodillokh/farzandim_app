'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/data/api';
import { useI18n } from '@/i18n';
import { useReserveStaffCards, useStaffCardReservations, useStaffCards } from '../hooks';

/**
 * Kartasi va raqami yo'q faol xodimlarga raqam berish (standart — hammasi tanlangan).
 * Nomzodlar xodimlar, kartalar va navbat to'liq yuklangandan keyingina hisoblanadi — aks holda
 * kartasi bor xodimlar ham ro'yxatga tushib, son noto'g'ri ko'rinadi.
 */
export function StaffReserveDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useI18n();
  const reserve = useReserveStaffCards();
  const staff = useQuery({ queryKey: ['staff', 'options', 'all'], queryFn: () => api.staff.options(), enabled: open });
  const cards = useStaffCards();
  const reservations = useStaffCardReservations();
  const ready = Boolean(staff.data && cards.data && reservations.data);
  const candidates = useMemo(() => {
    if (!staff.data || !cards.data || !reservations.data) return [];
    const busy = new Set([...cards.data.filter((c) => c.status === 'ACTIVE').map((c) => c.staffId), ...reservations.data.map((r) => r.staffId)]);
    return staff.data.filter((s) => !busy.has(s.id));
  }, [staff.data, cards.data, reservations.data]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    if (open) setSelected(new Set(candidates.map((s) => s.id)));
  }, [open, candidates]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allOn = candidates.length > 0 && candidates.every((s) => selected.has(s.id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('staffTime.batch.reserveTitle')}</DialogTitle>
          <DialogDescription>{t('staffTime.batch.reserveText')}</DialogDescription>
        </DialogHeader>
        {!ready ? (
          <div className="space-y-2" aria-busy="true" aria-label={t('common.loading')}>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : candidates.length === 0 ? (
          <p className="rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground">{t('staffTime.batch.none')}</p>
        ) : (
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox checked={allOn} onCheckedChange={(v) => setSelected(new Set(v ? candidates.map((s) => s.id) : []))} />
              {t('staffTime.batch.selectAll')}
            </label>
            <ul className="max-h-72 space-y-1 overflow-y-auto rounded-xl border p-2">
              {candidates.map((s) => (
                <li key={s.id}>
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/60">
                    <Checkbox checked={selected.has(s.id)} onCheckedChange={() => toggle(s.id)} />
                    <span className="truncate font-medium">{s.fullName}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">{t(`enums.role.${s.role}`)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" disabled={!ready || selected.size === 0} loading={reserve.isPending} onClick={() => reserve.mutate([...selected], { onSuccess: () => onOpenChange(false) })}>
            {t('staffTime.batch.reserveRun', { count: selected.size })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
