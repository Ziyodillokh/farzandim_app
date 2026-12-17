import type { GateDeviceView } from '@/data/contracts';

/** O'rnatish yo'riqnomasi (sayt). */
export const GATE_GUIDE_URL = 'https://farzandimedu.uz/gate/';
/** Demo rejimida o'rnatish buyrug'i production manzilini ko'rsatadi. */
export const GATE_PRODUCTION_ORIGIN = 'https://farzandimedu.uz';

const MINUTE_MS = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

/**
 * Qurilmada ishga tushiriladigan buyruq: skript `/gate/install.sh`, oxirida bir martalik kod.
 * wget — yangi o'rnatilgan Ubuntu/Debian'da ham bor (curl yo'q); `-nv` internet xatosini ko'rsatadi.
 */
export function gateInstallCommand(origin: string, pairCode: string): string {
  return `wget -nv -O- ${origin.replace(/\/+$/, '')}/gate/install.sh | sudo sh -s -- ${pairCode}`;
}

/** Buyruqdagi sayt: haqiqiy rejimda panel turgan sayt, demo'da (yoki brauzer manzili noma'lum bo'lsa) production. */
export function gateInstallOrigin(isHttp: boolean, windowOrigin: string | null): string {
  return isHttp && windowOrigin ? windowOrigin : GATE_PRODUCTION_ORIGIN;
}

export type OfflineFor = { unit: 'minutes' | 'hours' | 'days'; count: number };

/** Oxirgi aloqadan beri o'tgan vaqt (kamida 1 daqiqa) — «Aloqa yo'q · N daqiqa»; aloqa hech bo'lmagan bo'lsa `null`. */
export function offlineFor(lastSeenAt: string | null, now: Date): OfflineFor | null {
  if (!lastSeenAt) return null;
  const minutes = Math.max(1, Math.floor((now.getTime() - Date.parse(lastSeenAt)) / MINUTE_MS));
  if (minutes < MINUTES_PER_HOUR) return { unit: 'minutes', count: minutes };
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours < HOURS_PER_DAY) return { unit: 'hours', count: hours };
  return { unit: 'days', count: Math.floor(hours / HOURS_PER_DAY) };
}

/** Vaqt formati: bugun bo'lsa «HH:mm», boshqa kun — «d MMM, HH:mm» (mahalliy vaqt). */
export function momentPattern(at: Date, now: Date): string {
  const sameDay = at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth() && at.getDate() === now.getDate();
  return sameDay ? 'HH:mm' : 'd MMM, HH:mm';
}

/** Ulash kodining qolgan daqiqalari (yuqoriga yaxlitlangan); muddati o'tgan bo'lsa 0. */
export function pairCodeMinutesLeft(expiresAt: string, now: Date): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now.getTime()) / MINUTE_MS));
}

/**
 * Qurilma shu kod bilan ulandimi: onlayn va `pairedAt` kod berilgandagidan o'zgargan (backend ulanishda `pairedAt` ni
 * yangilaydi — qayta ulashda eski kalit bilan onlayn turgan qurilma «ulandi» deb ko'rinmaydi).
 */
export function isPairingDone(device: Pick<GateDeviceView, 'state' | 'pairedAt'> | undefined, pairedAtBefore: string | null): boolean {
  return device?.state === 'ONLINE' && device.pairedAt !== null && device.pairedAt !== pairedAtBefore;
}

/**
 * Yangi qurilma uchun nom: birinchisi «Asosiy kirish», u band bo'lsa «2-kirish», «3-kirish» … dan birinchi bo'shi.
 * `taken.length + 1` ta nomzoddan kamida bittasi albatta bo'sh.
 */
export function suggestGateName(taken: readonly string[], defaultName: string, numbered: (n: number) => string): string {
  const used = new Set(taken.map((name) => name.trim().toLowerCase()));
  if (!used.has(defaultName.toLowerCase())) return defaultName;
  const last = taken.length + 2;
  for (let n = 2; n < last; n += 1) {
    const candidate = numbered(n);
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return numbered(last);
}

/** Paneldagi ogohlantirishlar faqat ulangan qurilmada ma'noli (ulanmagan qurilmada holat hali yo'q). */
export function gateWarnings(device: Pick<GateDeviceView, 'state' | 'queueSize' | 'clockSynced'>): { queue: number; clockUnsynced: boolean } {
  if (device.state === 'PENDING') return { queue: 0, clockUnsynced: false };
  return { queue: Math.max(0, device.queueSize), clockUnsynced: device.clockSynced === false };
}
