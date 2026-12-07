// «Namuna maktabi» sozlamalari (TZ P23) — faqat muhit o'zgaruvchilaridan (env.schema.ts: DEMO_*). Parol kodda yo'q.

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../common/config/env.schema';

@Injectable()
export class DemoSchoolSettings {
  constructor(private readonly config: ConfigService<EnvConfig, true>) {}

  /** Tungi tiklash yoqilgan. */
  enabled(): boolean {
    return this.config.get('DEMO_SCHOOL_ENABLED', { infer: true }) === 'true';
  }

  /** Do'kon tekshiruvchilari paroli; yo'q — hisoblar parolsiz. */
  reviewerPassword(): string | undefined {
    return this.config.get('DEMO_REVIEWER_PASSWORD', { infer: true }) ?? undefined;
  }
}
