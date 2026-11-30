'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { QrCode } from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { ErrorState } from '@/components/common/error-state';
import { FormField } from '@/components/common/form-field';
import { SectionCard } from '@/components/common/section-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import type { School } from '@/data/contracts';
import { msg } from '@/data/schemas/common';
import { PUBLIC_PAGE_LIMITS, publicPageSchema, type PublicPage, type PublicPageInput } from '@/data/schemas/public-page';
import { useI18n } from '@/i18n';
import { usePublicPage, useUpdatePublicPage } from '../hooks';
import { CardQrPanel } from './card-qr-panel';

/** Forma: yo'nalishlar bitta matn maydonida (har qatorga bittasi). */
const formSchema = publicPageSchema.omit({ highlights: true }).extend({
  highlightsText: z
    .string()
    .default('')
    .superRefine((v, ctx) => {
      const lines = splitLines(v);
      if (lines.length > PUBLIC_PAGE_LIMITS.highlights || lines.some((l) => l.length > PUBLIC_PAGE_LIMITS.highlight)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: msg.tooLong });
      }
    }),
});

type FormValues = z.output<typeof formSchema>;

export function splitLines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function toValues(page: PublicPage): FormValues {
  const { highlights, founded, ...rest } = page;
  // 0 — «ko'rsatilmaydi»: maydon bo'sh turadi (forma `setValueAs` bo'shni yana 0 ga aylantiradi).
  return { ...rest, founded: (founded || undefined) as number, highlightsText: highlights.join('\n') };
}

export function toInput(values: FormValues): PublicPageInput {
  const { highlightsText, ...rest } = values;
  return { ...rest, highlights: splitLines(highlightsText) };
}

export function PublicPageCard({ school }: { school: School }) {
  const { t } = useI18n();
  const query = usePublicPage();

  return (
    <SectionCard icon={<QrCode />} title={t('settings.publicPage.title')} description={t('settings.publicPage.description')}>
      {query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
          <Skeleton className="h-[420px] rounded-xl" />
          <Skeleton className="h-[420px] rounded-xl" />
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_260px]">
          <PublicPageForm page={query.data.page} hasZone={school.latitude != null && school.longitude != null} />
          <CardQrPanel view={query.data} />
        </div>
      )}
    </SectionCard>
  );
}

function PublicPageForm({ page, hasZone }: { page: PublicPage; hasZone: boolean }) {
  const { t } = useI18n();
  const save = useUpdatePublicPage();
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: toValues(page) });
  const { errors, isDirty } = form.formState;

  useEffect(() => {
    if (!form.formState.isDirty) form.reset(toValues(page));
  }, [page, form]);

  const submit = form.handleSubmit(async (values) => {
    try {
      const next = await save.mutateAsync(toInput(values));
      form.reset(toValues(next.page));
    } catch {
      // toast — hooks ichida
    }
  });

  const line = (name: 'grades' | 'languages' | 'hours' | 'director', placeholder?: string) => (
    <FormField label={t(`settings.publicPage.${name}`)} htmlFor={`pp-${name}`} error={errors[name]} optional>
      <Input id={`pp-${name}`} maxLength={PUBLIC_PAGE_LIMITS.line} placeholder={placeholder} {...form.register(name)} />
    </FormField>
  );

  return (
    <form onSubmit={submit} className="grid min-w-0 gap-4" noValidate>
      <p className="text-sm text-muted-foreground">{t('settings.publicPage.formHint')}</p>
      <FormField label={t('settings.publicPage.about')} htmlFor="pp-about" error={errors.about} optional>
        <Textarea id="pp-about" rows={4} maxLength={PUBLIC_PAGE_LIMITS.about} placeholder={t('settings.publicPage.aboutPlaceholder')} {...form.register('about')} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t('settings.publicPage.founded')} htmlFor="pp-founded" error={errors.founded} optional>
          <Input
            id="pp-founded"
            type="number"
            inputMode="numeric"
            min={0}
            max={2100}
            placeholder="2005"
            {...form.register('founded', { setValueAs: (v: unknown) => (v === '' || v == null ? 0 : Number(v)) })}
          />
        </FormField>
        {line('grades', t('settings.publicPage.gradesPlaceholder'))}
        {line('languages', t('settings.publicPage.languagesPlaceholder'))}
        {line('hours', t('settings.publicPage.hoursPlaceholder'))}
      </div>
      {line('director')}
      <FormField label={t('settings.publicPage.highlights')} htmlFor="pp-highlights" error={errors.highlightsText} hint={t('settings.publicPage.highlightsHint')} optional>
        <Textarea id="pp-highlights" rows={4} {...form.register('highlightsText')} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t('settings.publicPage.website')} htmlFor="pp-website" error={errors.website} optional>
          <Input id="pp-website" inputMode="url" placeholder="maktab.uz" {...form.register('website')} />
        </FormField>
        <FormField label={t('settings.publicPage.email')} htmlFor="pp-email" error={errors.email} optional>
          <Input id="pp-email" type="email" inputMode="email" {...form.register('email')} />
        </FormField>
        <FormField label={t('settings.publicPage.telegram')} htmlFor="pp-telegram" error={errors.telegram} optional>
          <Input id="pp-telegram" placeholder="@maktab" {...form.register('telegram')} />
        </FormField>
        <FormField label={t('settings.publicPage.instagram')} htmlFor="pp-instagram" error={errors.instagram} optional>
          <Input id="pp-instagram" placeholder="@maktab" {...form.register('instagram')} />
        </FormField>
      </div>
      <div className="flex items-start justify-between gap-4 rounded-xl px-1">
        <div className="min-w-0">
          <Label htmlFor="pp-map">{t('settings.publicPage.showMap')}</Label>
          <p className="mt-0.5 text-xs text-muted-foreground">{t(hasZone ? 'settings.publicPage.showMapHint' : 'settings.publicPage.showMapNoZone')}</p>
        </div>
        <Controller
          control={form.control}
          name="showMap"
          render={({ field }) => <Switch id="pp-map" checked={Boolean(field.value)} disabled={!hasZone} onCheckedChange={field.onChange} />}
        />
      </div>
      <div className="flex justify-end gap-2 border-t border-border/50 pt-4 dark:border-white/[0.06]">
        <Button type="button" variant="ghost" disabled={!isDirty || save.isPending} onClick={() => form.reset(toValues(page))}>
          {t('settings.publicPage.reset')}
        </Button>
        <Button type="submit" disabled={!isDirty} loading={save.isPending}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}
