// «Namuna maktabi» (TZ P23) ni hozir yaratish yoki boshlang'ich holatga qaytarish (serverda, bir martalik):
//
//   DEMO_REVIEWER_PASSWORD=... npx tsx scripts/school/demo-school.ts
//
// Tungi cron (`DEMO_SCHOOL_ENABLED=true`) ham xuddi shu ishni qiladi. Parol faqat muhitdan; chiqishda ko'rsatilmaydi.
// Ota-ona yozishmalari uchun `SCHOOL_DATA_KEY`, daftar rasmlari uchun `MINIO_*` kerak — yo'q bo'lsa o'sha qism
// ogohlantirish bilan tushib qoladi.

import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import type { EnvConfig } from '../../src/common/config/env.schema';
import { BUCKETS } from '../../src/common/storage/storage.constants';
import { StorageService } from '../../src/common/storage/storage.service';
import { tashkentDay } from '../../src/common/time/tashkent';
import { SchoolCryptoService } from '../../src/school/common/school-crypto.service';
import { DEMO_REVIEWERS, DEMO_SCHOOL_CODE } from '../../src/school/demo/demo-school.data';
import { DemoPhotoStore } from '../../src/school/demo/demo-photos';
import { resetDemoSchool } from '../../src/school/demo/demo-school.reset';

const config = { get: (key: string) => process.env[key] } as unknown as ConfigService<EnvConfig, true>;

function photoStore(): DemoPhotoStore | undefined {
  if (!process.env.MINIO_ENDPOINT) return undefined;
  const storage = new StorageService(config);
  return { upload: (key, body, type) => storage.upload(BUCKETS.schoolHomework, key, body, type) };
}

async function main(): Promise<void> {
  const reviewerPassword = process.env.DEMO_REVIEWER_PASSWORD || undefined;
  if (reviewerPassword !== undefined && reviewerPassword.length < 12) throw new Error('DEMO_REVIEWER_PASSWORD: kamida 12 belgi');
  const crypto = new SchoolCryptoService(config);
  const prisma = new PrismaClient();
  try {
    const result = await resetDemoSchool(prisma, {
      today: tashkentDay(),
      reviewerPassword,
      encrypt: crypto.isConfigured() ? (plain) => crypto.encrypt(plain) : undefined,
      photoStore: photoStore(),
      warn: (message) => process.stderr.write(`DIQQAT: ${message}\n`),
    });
    process.stdout.write(
      [
        `«Namuna maktabi» ${result.created ? 'yaratildi' : 'tiklandi'} (kod: ${DEMO_SCHOOL_CODE})`,
        `Tekshiruvchi loginlari: ${DEMO_REVIEWERS.join(', ')}`,
        `Daftar rasmlari: ${result.photos}, ota-ona yozishmalari: ${result.threads}`,
        reviewerPassword ? 'Parol: DEMO_REVIEWER_PASSWORD dan' : 'DIQQAT: DEMO_REVIEWER_PASSWORD yo\'q — tekshiruvchilar kira olmaydi',
        '',
      ].join('\n'),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
