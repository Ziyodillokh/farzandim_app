'use client';

import { Clock4 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/i18n';
import { hoursLabel, lateBadge } from '../format';
import { useMyStaffMonth } from '../hooks';

const RECENT_DAYS = 5;

/** Profil: xodimning o'z oyi — kelgan kunlar, kechikishlar, ish vaqti va oxirgi kunlar (faqat o'zi ko'radi). */
export function MyTimeCard({ enabled }: { enabled: boolean }) {
  const { t, formatDate } = useI18n();
  const mine = useMyStaffMonth(undefined, enabled);
  const row = mine.data?.row;
  if (!row) return null;
  const recent = Object.values(row.days)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, RECENT_DAYS);

  return (
    <div className="rounded-2xl border p-3">
      <p className="flex items-center gap-2 text-sm font-medium">
        <Clock4 className="h-4 w-4 text-muted-foreground" />
        {t('staffTime.mine.title')}
        <span className="ml-auto text-xs font-normal capitalize text-muted-foreground">{mine.data && formatDate(`${mine.data.month}-01`, 'LLLL yyyy')}</span>
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Stat label={t('staffTime.mine.present')} value={String(row.totals.present)} />
        <Stat label={t('staffTime.mine.late')} value={String(row.totals.late)} />
        <Stat label={t('staffTime.mine.worked')} value={hoursLabel(row.totals.workedMinutes)} />
      </div>
      {recent.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">{t('staffTime.mine.empty')}</p>
      ) : (
        <ul className="mt-3 space-y-1 text-xs">
          {recent.map((d) => (
            <li key={d.date} className="flex items-center gap-2">
              <span className="w-20 text-muted-foreground">{formatDate(d.date, 'd MMM, EEE')}</span>
              {d.status === 'EXCUSED' ? (
                <Badge variant="info" size="sm">
                  {t(`staffTime.excuse.${d.excuse ?? 'OTHER'}`)}
                </Badge>
              ) : (
                <span className="font-mono tabular-nums">
                  {d.inAt ?? '—'} – {d.outAt && !d.inside ? d.outAt : '…'}
                </span>
              )}
              {d.lateMinutes > 0 && (
                <Badge variant="warning" size="sm">
                  {lateBadge(d.lateMinutes, t)}
                </Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-primary/[0.04] px-2 py-2 ring-1 ring-inset ring-border/50 dark:bg-white/[0.03]">
      <p className="font-display text-lg font-semibold tabular-nums">{value}</p>
      <p className="text-2xs text-muted-foreground">{label}</p>
    </div>
  );
}
