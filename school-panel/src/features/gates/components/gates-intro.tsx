'use client';

import { ExternalLink, Info } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useI18n } from '@/i18n';
import { GATE_GUIDE_URL } from '../model';

/** Sahifa boshidagi izoh: o'qigichlar doim yoniq qurilmaga ulanadi + o'rnatish yo'riqnomasi (yangi oynada). */
export function GatesIntro() {
  const { t } = useI18n();
  return (
    <div className="mb-5 flex flex-col gap-3 rounded-2xl bg-primary/[0.06] p-4 text-sm ring-1 ring-inset ring-primary/15 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex min-w-0 items-start gap-2.5 leading-relaxed">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <span>{t('gates.intro')}</span>
      </p>
      <Button asChild variant="outline" size="sm" className="shrink-0 self-start sm:self-auto">
        <a href={GATE_GUIDE_URL} target="_blank" rel="noopener noreferrer">
          {t('gates.guide')}
          <ExternalLink />
        </a>
      </Button>
    </div>
  );
}
