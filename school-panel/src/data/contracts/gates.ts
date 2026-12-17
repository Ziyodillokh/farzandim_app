import type { Id, IsoDateTime } from './common';

/**
 * «Parvoz Gate» — maktab kirishidagi doim yoniq kichik Linux qurilma: USB NFC o'qigichlar unga ulanadi, agent panelda
 * berilgan bir martalik kod bilan maktabga ulanadi, tegishlarni o'z kaliti bilan yozadi va har 60 s da aloqa beradi.
 *
 * Holat: PENDING — hali ulanmagan; ONLINE — oxirgi aloqa 180 s ichida; OFFLINE — undan eski.
 */
export type GateDeviceState = 'PENDING' | 'ONLINE' | 'OFFLINE';

export type GateReaderView = {
  key: string;
  label: string;
  connected: boolean;
  lastTapAt: IsoDateTime | null;
};

export type GateDeviceView = {
  id: Id;
  name: string;
  state: GateDeviceState;
  pairedAt: IsoDateTime | null;
  /** Faqat ishlatilmagan kod amal qilayotganda to'ldirilgan. */
  pairCodeExpiresAt: IsoDateTime | null;
  lastSeenAt: IsoDateTime | null;
  lastTapAt: IsoDateTime | null;
  hostname: string | null;
  version: string | null;
  /** Qurilmada navbatda turgan (serverga hali yuborilmagan) tegishlar. */
  queueSize: number;
  /** Qurilma soati serverga mosmi; `null` — hali ma'lum emas. */
  clockSynced: boolean | null;
  readers: GateReaderView[];
  createdAt: IsoDateTime;
  createdByName: string;
};

/** Yangi qurilma yoki yangi ulash kodi: `pairCode` (masalan `K7MQ-2XPA`) faqat shu javobda ko'rinadi. */
export type GatePairing = {
  device: GateDeviceView;
  pairCode: string;
  pairCodeExpiresAt: IsoDateTime;
};

/** Maktabdagi qurilmalar chegarasi (backend 409 `GATE_LIMIT`). */
export const GATE_DEVICE_LIMIT = 10;
/** Qurilma nomi uzunligi. */
export const GATE_NAME_MAX = 60;
/** Shu vaqt ichida aloqa bo'lsa — «Onlayn». */
export const GATE_ONLINE_WINDOW_MS = 180_000;
/** Ulash kodi amal qilish muddati. */
export const GATE_PAIR_CODE_TTL_MS = 30 * 60_000;
