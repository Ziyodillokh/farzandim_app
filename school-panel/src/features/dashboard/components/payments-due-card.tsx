'use client';

import { Receipt, Wallet } from 'lucide-react';
import Link from 'next/link';

import { SectionCard } from '@/components/common/section-card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { IsoDate } from '@/data/contracts';
import type { PaymentRow } from '@/data/mock/services/comms';
import { usePayments } from '@/features/reminders/hooks';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';
import { ICON_CHIP, TILE } from '../lib/tile';

/** Kartada ko'rsatiladigan oilalar soni. */
const VISIBLE = 6;
/** Yaqin sanalar so'rovi: to'xtatilganlar chiqarib tashlangach ham `VISIBLE` ta qolishi uchun zaxira bilan. */
const UPCOMING_FETCH = 30;
const DAY_MS = 86_400_000;

const BASE = { page: 1, sortBy: 'nextDate', sortDir: 'asc' } as const;

/** `today` dan `date` gacha kalendar kunlari (o'tgan bo'lsa — manfiy). */
export function daysUntil(today: IsoDate, date: IsoDate): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
}

/**
 * Avval sanasi o'tganlar (eng eskisi birinchi), keyin eng yaqin kelayotgan sanalar (to'xtatilganlarsiz) —
 * ko'pi bilan `VISIBLE` ta. Yaqin 30 kunda sana bo'lmasa ham karta eng yaqinlarini ko'rsatadi.
 */
export function duePaymentsOf(overdue: readonly PaymentRow[], upcoming: readonly PaymentRow[]): PaymentRow[] {
  return [...overdue, ...upcoming.filter((r) => !r.paused && !r.overdue)].slice(0, VISIBLE);
}

function DueLabel({ today, date }: { today: IsoDate; date: IsoDate }) {
  const { t } = useI18n();
  const days = daysUntil(today, date);
  if (days < 0) return <span className="font-medium text-destructive">{t('dashboard.payments.overdue', { days: -days })}</span>;
  if (days === 0) return <span className="font-medium text-warning">{t('dashboard.payments.today')}</span>;
  return <span>{t('dashboard.payments.left', { days })}</span>;
}

/**
 * Buxgalter bosh sahifasi: navbatdagi to'lovlar — sanasi o'tgan va yaqin oilalar (to'xtatilganlarsiz).
 * Ro'yxat /reminders/payments bilan bir xil servisdan; "qarz" so'zi ishlatilmaydi (TZ 4.5).
 */
export function PaymentsDueCard({ today }: { today: IsoDate }) {
  const { t, formatDate } = useI18n();
  const overdue = usePayments({ ...BASE, limit: VISIBLE, filter: 'OVERDUE' });
  const upcoming = usePayments({ ...BASE, limit: UPCOMING_FETCH, filter: 'ALL' });
  const loading = overdue.isLoading || upcoming.isLoading;
  const rows = duePaymentsOf(overdue.data?.items ?? [], upcoming.data?.items ?? []);

  return (
    <SectionCard
      title={t('dashboard.payments.title')}
      description={t('dashboard.payments.subtitle')}
      icon={<Wallet />}
      actions={
        <Button asChild variant="ghost" size="sm">
          <Link href="/reminders/payments">{t('dashboard.payments.all')}</Link>
        </Button>
      }
      bodyClassName="p-3"
    >
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t('dashboard.payments.empty')}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const late = r.nextDate < today;
            return (
              <li key={r.id} className={cn(TILE, 'flex items-center gap-3 px-2.5 py-2')}>
                <div
                  className={cn(
                    ICON_CHIP,
                    'w-11 flex-col py-1',
                    late
                      ? 'bg-destructive/10 text-destructive ring-destructive/15'
                      : r.dueSoon
                        ? 'bg-warning/10 text-warning ring-warning/15'
                        : 'bg-primary/10 text-primary ring-primary/15',
                  )}
                >
                  <span className="font-display text-base font-semibold leading-tight">{formatDate(r.nextDate, 'd')}</span>
                  <span className="text-[0.62rem] font-medium uppercase tracking-wide">{formatDate(r.nextDate, 'MMM')}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.guardianName}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {r.children.map((c) => `${c.name} (${c.className})`).join(', ') || '—'}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5 text-xs text-muted-foreground">
                  <DueLabel today={today} date={r.nextDate} />
                  {r.openVerifications > 0 && (
                    <span className="inline-flex items-center gap-1 text-info">
                      <Receipt className="h-3 w-3" />
                      {t('dashboard.payments.verification')}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
