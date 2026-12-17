'use client';

import { Badge } from '@/components/ui/badge';
import type { GateDeviceView } from '@/data/contracts';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';
import { offlineFor } from '../model';

const VARIANT = { ONLINE: 'success', OFFLINE: 'destructive', PENDING: 'warning' } as const;

/** Holat: «Onlayn» (yashil), «Aloqa yo'q · N daqiqa» (qizil), «Ulanish kutilmoqda» (sariq). */
export function GateStateBadge({ device, now }: { device: Pick<GateDeviceView, 'state' | 'lastSeenAt'>; now: Date }) {
  const { t } = useI18n();
  const off = device.state === 'OFFLINE' ? offlineFor(device.lastSeenAt, now) : null;
  const label = off ? t(`gates.offline.${off.unit}`, { count: off.count }) : t(`gates.state.${device.state}`);
  return (
    <Badge variant={VARIANT[device.state]} className="shrink-0 whitespace-nowrap" data-state={device.state}>
      <span aria-hidden className={cn('h-1.5 w-1.5 rounded-full bg-current', device.state === 'ONLINE' && 'animate-pulse')} />
      {label}
    </Badge>
  );
}
