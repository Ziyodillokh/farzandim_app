// «Namuna maktabi» (TZ P23) ni hozir yaratish yoki boshlang'ich holatga qaytarish (serverda, bir martalik):
//
//   DEMO_REVIEWER_PASSWORD=... npx tsx scripts/school/demo-school.ts
//
// Tungi cron (`DEMO_SCHOOL_ENABLED=true`) ham xuddi shu ishni qiladi. Parol faqat muhitdan; chiqishda ko'rsatilmaydi.

import { PrismaClient } from '@prisma/client';
import { tashkentDay } from '../../src/common/time/tashkent';
import { DEMO_REVIEWERS, DEMO_SCHOOL_CODE } from '../../src/school/demo/demo-school.data';
import { resetDemoSchool } from '../../src/school/demo/demo-school.reset';

async function main(): Promise<void> {
  const reviewerPassword = process.env.DEMO_REVIEWER_PASSWORD || undefined;
  if (reviewerPassword !== undefined && reviewerPassword.length < 12) throw new Error('DEMO_REVIEWER_PASSWORD: kamida 12 belgi');
  const prisma = new PrismaClient();
  try {
    const result = await resetDemoSchool(prisma, { today: tashkentDay(), reviewerPassword });
    process.stdout.write(
      [
        `«Namuna maktabi» ${result.created ? 'yaratildi' : 'tiklandi'} (kod: ${DEMO_SCHOOL_CODE})`,
        `Tekshiruvchi loginlari: ${DEMO_REVIEWERS.join(', ')}`,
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
