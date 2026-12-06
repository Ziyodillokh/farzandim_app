'use client';

import { MoonStar } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';

import { ErrorState } from '@/components/common/error-state';
import { FormField } from '@/components/common/form-field';
import { SectionCard } from '@/components/common/section-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { DEFAULT_NOTIFY_POLICY, type NotifyPolicy } from '@/data/contracts';
import { notifyPolicySchema } from '@/data/schemas/school';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';
import { useNotifyPolicy, useUpdateNotifyPolicy } from '../hooks';
import { TILE } from '../styles';

const samePolicy = (a: NotifyPolicy, b: NotifyPolicy) =>
  a.quietFrom === b.quietFrom && a.quietTo === b.quietTo && a.quietSunday === b.quietSunday && a.quietHolidays === b.quietHolidays;

/**
 * Sokin soatlar (TZ U41) — maktab siyosati: bu vaqtda o'qituvchilar ilovasiga shoshilinch bo'lmagan push bormaydi (ertalabki
 * yig'mada keladi). Faqat `settings.manage` egalariga ko'rsatiladi (sahifada `Can` bilan o'ralgan).
 */
export function QuietHoursCard() {
  const { t } = useI18n();
  const query = useNotifyPolicy();
  const save = useUpdateNotifyPolicy();
  const [draft, setDraft] = useState<NotifyPolicy>(DEFAULT_NOTIFY_POLICY);

  // Server qiymati kelganda yoki saqlangandan keyin — qoralama shunga teng.
  useEffect(() => {
    if (query.data) setDraft(query.data);
  }, [query.data]);

  const card = (body: ReactNode) => (
    <SectionCard icon={<MoonStar />} title={t('settings.quietHours.title')} description={t('settings.quietHours.description')}>
      {body}
    </SectionCard>
  );
  if (query.isError) return card(<ErrorState error={query.error} onRetry={() => void query.refetch()} />);
  if (!query.data) return card(<Skeleton className="h-40 rounded-xl" />);

  const parsed = notifyPolicySchema.safeParse(draft);
  const timeError = parsed.success ? undefined : t('errors.form.invalidTime');
  const dirty = !samePolicy(draft, query.data);
  const overnight = draft.quietFrom > draft.quietTo;
  const set = (patch: Partial<NotifyPolicy>) => setDraft((current) => ({ ...current, ...patch }));

  return card(
    <form
      className="space-y-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (parsed.success && dirty) save.mutate(parsed.data);
      }}
    >
      <div className={cn('grid gap-4 p-4 sm:grid-cols-2', TILE)}>
        <FormField label={t('settings.quietHours.from')} htmlFor="qh-from">
          <Input id="qh-from" type="time" value={draft.quietFrom} onChange={(e) => set({ quietFrom: e.target.value })} aria-invalid={Boolean(timeError) || undefined} />
        </FormField>
        <FormField label={t('settings.quietHours.to')} htmlFor="qh-to" error={timeError ? { message: timeError } : undefined}>
          <Input id="qh-to" type="time" value={draft.quietTo} onChange={(e) => set({ quietTo: e.target.value })} aria-invalid={Boolean(timeError) || undefined} />
        </FormField>
        {parsed.success && (
          <p className="text-sm text-muted-foreground sm:col-span-2">
            {t(overnight ? 'settings.quietHours.overnight' : 'settings.quietHours.sameDay', { from: draft.quietFrom, to: draft.quietTo })}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className={cn('flex items-center justify-between gap-3 p-4', TILE)}>
          <Label htmlFor="qh-sunday">{t('settings.quietHours.sunday')}</Label>
          <Switch id="qh-sunday" checked={draft.quietSunday} onCheckedChange={(checked) => set({ quietSunday: checked })} />
        </div>
        <div className={cn('flex items-center justify-between gap-3 p-4', TILE)}>
          <Label htmlFor="qh-holidays">{t('settings.quietHours.holidays')}</Label>
          <Switch id="qh-holidays" checked={draft.quietHolidays} onCheckedChange={(checked) => set({ quietHolidays: checked })} />
        </div>
      </div>

      <p className="text-xs text-muted-foreground">{t('settings.quietHours.hint')}</p>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="ghost"
          disabled={samePolicy(draft, DEFAULT_NOTIFY_POLICY)}
          onClick={() => setDraft({ ...DEFAULT_NOTIFY_POLICY })}
          title={t('settings.quietHours.defaults')}
        >
          {t('settings.quietHours.reset')}
        </Button>
        <Button type="submit" disabled={!dirty || !parsed.success || save.isPending}>
          {t('common.save')}
        </Button>
      </div>
    </form>,
  );
}
