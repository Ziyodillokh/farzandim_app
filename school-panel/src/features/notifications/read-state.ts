import type { NotificationItem } from '@/data/contracts';
import { toIsoDate } from '@/data/mock/calendar';

/** O'qilmaganlar soni — o'qilganlik serverda (TZ U44, `item.read`). */
export function unreadCount(items: readonly Pick<NotificationItem, 'read'>[]): number {
  return items.filter((item) => !item.read).length;
}

/** "Bugun" / "Oldinroq" guruhlari (demo soati kuni bo'yicha), tartib saqlanadi. */
export function groupByDay<T extends Pick<NotificationItem, 'at'>>(items: readonly T[], today: string): { today: T[]; earlier: T[] } {
  const isToday = (item: T) => {
    const d = new Date(item.at);
    return !Number.isNaN(d.getTime()) && toIsoDate(d) === today;
  };
  return { today: items.filter(isToday), earlier: items.filter((i) => !isToday(i)) };
}
