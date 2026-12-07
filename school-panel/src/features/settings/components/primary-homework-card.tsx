'use client';

import { NotebookPen } from 'lucide-react';
import { useEffect, useState } from 'react';

import { SectionCard } from '@/components/common/section-card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { School } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';
import { useSetPrimaryHomework } from '../hooks';
import { TILE } from '../styles';

/**
 * Boshlang'ich sinflarda uy ishi (TZ U20, P20c): yoqilmaguncha o'qituvchi ilovasidan 1–4-sinflarga yozma uy ishi berilmaydi
 * (server 403 `PRIMARY_HOMEWORK_OFF`); panel orqali berish bunga bog'liq emas. Faqat `settings.manage` egalariga (sahifada
 * `Can` bilan o'ralgan); almashtirish darhol saqlanadi (faqat shu bayroq — profilning boshqa maydonlariga tegmaydi).
 */
export function PrimaryHomeworkCard({ school }: { school: School }) {
  const { t } = useI18n();
  const save = useSetPrimaryHomework();
  const saved = school.primaryHomework === true;
  // Tanlangan qiymat server qiymati yangilanguncha ko'rinib turadi (saqlangach qayta yuklash tugaguncha orqaga sakramaydi).
  const [wanted, setWanted] = useState<boolean | null>(null);
  useEffect(() => {
    if (wanted !== null && (wanted === saved || save.isError)) setWanted(null);
  }, [wanted, saved, save.isError]);

  return (
    <SectionCard icon={<NotebookPen />} title={t('settings.primaryHomework.title')} description={t('settings.primaryHomework.description')}>
      <div className="space-y-3">
        <div className={cn('flex items-center justify-between gap-3 p-4', TILE)}>
          <Label htmlFor="primary-homework">{t('settings.primaryHomework.label')}</Label>
          <Switch
            id="primary-homework"
            checked={wanted ?? saved}
            disabled={wanted !== null || save.isPending}
            onCheckedChange={(checked) => {
              setWanted(checked);
              save.mutate(checked);
            }}
          />
        </div>
        <p className="text-xs text-muted-foreground">{t('settings.primaryHomework.hint')}</p>
      </div>
    </SectionCard>
  );
}
