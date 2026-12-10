'use client';

/**
 * «Parvoz Employees» ilovasining maktab bo'yicha kaliti (TZ U09): o'chirilsa shu maktab o'qituvchilarining telefonlari
 * «Ilova vaqtincha o'chirilgan» holatiga o'tadi (sessiyalar saqlanadi), maktab paneli ishlayveradi. O'chirish —
 * tasdiq bilan; yoqish — darhol.
 */

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { schoolsApi } from '@/lib/api/admin.api';
import type { AdminSchool } from '@/types/api.types';
import { schoolsErrorMessage } from './schools-errors';
import { schoolsKeys } from './schools-keys';

export function SchoolUstozToggle({ school }: { school: AdminSchool }) {
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => schoolsApi.setUstoz(school.id, enabled),
    onSuccess: (updated) => {
      qc.setQueryData(schoolsKeys.detail(school.id), updated);
      void qc.invalidateQueries({ queryKey: schoolsKeys.all });
      setConfirming(false);
      toast.success(updated.ustozEnabled ? '«Parvoz Employees» yoqildi' : '«Parvoz Employees» bu maktabda o\'chirildi');
    },
    onError: (e) => toast.error(schoolsErrorMessage(e)),
  });

  const onChange = (next: boolean) => {
    if (next) toggle.mutate(true);
    else setConfirming(true);
  };

  return (
    <section className="space-y-3 rounded-xl border border-border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-semibold">
            <Smartphone className="h-4 w-4" aria-hidden /> «Parvoz Employees» ilovasi
          </h3>
          <p className="text-sm text-muted-foreground">
            O&apos;chirilsa, shu maktab o&apos;qituvchilarining telefonlari «Ilova vaqtincha o&apos;chirilgan» holatiga o&apos;tadi.
            Ulanishlar saqlanadi, maktab paneli ishlayveradi.
          </p>
        </div>
        <Switch
          checked={school.ustozEnabled}
          disabled={toggle.isPending}
          onCheckedChange={onChange}
          aria-label="«Parvoz Employees» ilovasini yoqish yoki o'chirish"
        />
      </div>
      {confirming && (
        <div role="alert" className="space-y-3 rounded-lg bg-destructive/10 p-3 text-sm">
          <p>
            <b>{school.name}</b> o&apos;qituvchilari ilovadan foydalana olmaydi. Davom etasizmi?
          </p>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={toggle.isPending}>
              Bekor qilish
            </Button>
            <Button size="sm" variant="destructive" onClick={() => toggle.mutate(false)} disabled={toggle.isPending}>
              {toggle.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              O&apos;chirish
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
