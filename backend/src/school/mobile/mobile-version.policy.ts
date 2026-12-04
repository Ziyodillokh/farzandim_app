// «Parvoz Ustoz» versiya siyosati (TZ U09). Eng kichik va oxirgi versiya — `config/app-versions.json` → `teacher` (ota-ona va
// bola ilovalari bilan bitta manba). Ilova har so'rovda `X-App-Version` yuboradi; `minSupported` dan eskisi — 426
// UPDATE_REQUIRED (ilova «Yangilang» ekranini ko'rsatadi, do'kon havolasi javobda). Sarlavha yo'q yoki buzuq — o'tkaziladi.
// Konfiguratsiya o'qilmasa ham o'tkaziladi: sozlama xatosi o'qituvchilarni ilovadan chiqarib yubormasin.

import { HttpException, Injectable, Logger } from '@nestjs/common';
import { AppVersionEntry, AppVersionService, PlatformInfo } from '../../modules/app-version/app-version.service';
import { compareVersions, isValidVersion } from '../../modules/app-version/store-version.utils';

/** Ilova har so'rovda yuboradigan versiya sarlavhasi (kichik harfda — Fastify sarlavhalari). */
export const APP_VERSION_HEADER = 'x-app-version';
const CACHE_MS = 60_000;
/** RFC 7231 «426 Upgrade Required» (`HttpStatus` da yo'q). */
const UPGRADE_REQUIRED = 426;

export type MobilePlatform = 'ANDROID' | 'IOS';

/** `/school/mobile/config` javobi. */
export interface MobileConfigView {
  platform: MobilePlatform;
  latest: string;
  minSupported: string;
  /** So'rovdagi versiya `minSupported` dan eski — ilova ishlamaydi, yangilash shart. */
  updateRequired: boolean;
  /** Yangiroq versiya bor (majburiy emas, agar `isForceUpdate` bo'lmasa). */
  updateAvailable: boolean;
  isForceUpdate: boolean;
  releaseNotes: string;
  storeUrl: string | null;
  /** Server vaqti (ms) — ilova refresh imzosi uchun soat farqini hisoblaydi. */
  serverTime: number;
}

/** `1.2.3+45` → `1.2.3`; yaroqsiz — `null`. */
export function versionCore(raw: string | null | undefined): string | null {
  const core = (raw ?? '').trim().split('+')[0] ?? '';
  return isValidVersion(core) ? core : null;
}

export function toPlatform(raw: string | null | undefined): MobilePlatform {
  return String(raw ?? '').toUpperCase() === 'IOS' ? 'IOS' : 'ANDROID';
}

@Injectable()
export class MobileVersionPolicy {
  private readonly logger = new Logger(MobileVersionPolicy.name);
  private cache: { entry: AppVersionEntry; at: number } | null = null;

  constructor(private readonly versions: AppVersionService) {}

  /** Eski ilova — 426 UPDATE_REQUIRED. */
  async assertSupported(platform: string | null | undefined, version: string | null | undefined): Promise<void> {
    const core = versionCore(version);
    if (!core) return;
    const info = await this.info(toPlatform(platform));
    if (info && compareVersions(core, info.minSupported) < 0) {
      throw new HttpException(
        { code: 'UPDATE_REQUIRED', message: 'Please update the app', minVersion: info.minSupported, storeUrl: storeUrlOf(info) },
        UPGRADE_REQUIRED,
      );
    }
  }

  async config(platformRaw: unknown, versionRaw: unknown): Promise<MobileConfigView> {
    const platform = toPlatform(typeof platformRaw === 'string' ? platformRaw : null);
    const core = versionCore(typeof versionRaw === 'string' ? versionRaw : null);
    const info = (await this.info(platform)) ?? { latest: '0.0.0', minSupported: '0.0.0' };
    return {
      platform,
      latest: info.latest,
      minSupported: info.minSupported,
      updateRequired: core !== null && compareVersions(core, info.minSupported) < 0,
      updateAvailable: core !== null && compareVersions(core, info.latest) < 0,
      isForceUpdate: info.isForceUpdate ?? false,
      releaseNotes: info.releaseNotes ?? '',
      storeUrl: storeUrlOf(info),
      serverTime: Date.now(),
    };
  }

  private async info(platform: MobilePlatform): Promise<PlatformInfo | null> {
    if (!this.cache || Date.now() - this.cache.at > CACHE_MS) {
      try {
        this.cache = { entry: await this.versions.getVersion('teacher'), at: Date.now() };
      } catch (error) {
        this.logger.warn(`teacher app version config unavailable: ${error instanceof Error ? error.message : String(error)}`);
        return null;
      }
    }
    const { entry } = this.cache;
    const info = platform === 'IOS' ? entry.ios : entry.android;
    // Platformada berilmagan matn va majburiylik — umumiy qiymatdan (fayl qanday yozilganidan qat'i nazar).
    return { ...info, releaseNotes: info.releaseNotes ?? entry.releaseNotes, isForceUpdate: info.isForceUpdate ?? entry.isForceUpdate };
  }
}

function storeUrlOf(info: Partial<PlatformInfo>): string | null {
  return info.playStoreUrl ?? info.appStoreUrl ?? null;
}
