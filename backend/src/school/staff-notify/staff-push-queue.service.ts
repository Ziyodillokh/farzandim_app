// Xodim pushini navbatga qo'yish (TZ P18). Ishlab chiqaruvchilar (ota-ona xabari, erta ketish, uy ishi…) to'g'ridan-to'g'ri
// FCM'ga emas, shu yerga yozadi — yetkazish vaqtini dispetcher hal qiladi (sokin soatlar, joriy dars, kunlik chegara).
// Takrorlar birlashtiriladi: o'sha xodimda o'sha `dedupeKey` li ochiq (PENDING / HELD) element bo'lsa — soni oshadi.
// Bitta atomik `INSERT … ON CONFLICT` (qisman unikal indeks): parallel yozuvlarda ham, ishlab chiqaruvchining
// tranzaksiyasi ichida ham to'g'ri ishlaydi (unikallik xatosi tranzaksiyani to'xtatib qo'ymaydi).

import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { StaffPushKind } from './staff-push.i18n';
import { StaffPushUrgency } from './staff-push-rules';

type Db = Prisma.TransactionClient | PrismaService;

export interface StaffPushInput {
  schoolId: string;
  staffId: string;
  kind: StaffPushKind;
  urgency: StaffPushUrgency;
  classId?: string | null;
  /** Bir xil hodisa uchun bir xil kalit (masalan `PARENT_MESSAGE:<threadId>`). */
  dedupeKey: string;
  /** Ilova ochadigan joy — faqat id'lar (ism / matn YO'Q). */
  data?: Record<string, string>;
}

/** Push `data` — FCM faqat satr qabul qiladi; bir nechta qisqa id (ism yoki matn sig'maydi). */
const MAX_DATA_KEYS = 8;
const MAX_DATA_KEY = 32;
const MAX_DATA_VALUE = 64;
const dataSchema = z
  .record(z.string().min(1).max(MAX_DATA_KEY), z.string().max(MAX_DATA_VALUE))
  .refine((value) => Object.keys(value).length <= MAX_DATA_KEYS, { message: 'too many data keys' });

@Injectable()
export class StaffPushQueueService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Yangi element yoki ochig'iga qo'shish. Shoshilinch (NOW) takror elementni NOW qiladi va ushlangan bo'lsa ozod qiladi
   * (dispetcher sokin vaqtda rozilik bo'lmasa uni yana ushlaydi). Bo'sh `data` mavjudini o'chirmaydi.
   */
  async enqueue(input: StaffPushInput, db: Db = this.prisma): Promise<void> {
    const data = dataSchema.parse(input.data ?? {});
    await db.$executeRaw`
      INSERT INTO "school_staff_push_queue" AS q
        ("id", "school_id", "staff_id", "kind", "urgency", "class_id", "dedupe_key", "data", "updated_at")
      VALUES (${randomUUID()}, ${input.schoolId}, ${input.staffId}, ${input.kind}, ${input.urgency}::"SchoolStaffPushUrgency",
              ${input.classId ?? null}, ${input.dedupeKey}, ${JSON.stringify(data)}::jsonb, now())
      ON CONFLICT ("staff_id", "dedupe_key") WHERE "status" IN ('PENDING', 'HELD')
      DO UPDATE SET
        "count" = q."count" + 1,
        -- Turli sinflardan yig'ilsa — matnda sinf ko'rsatilmaydi (yig'ma). Bir kalitning barcha ishlab chiqaruvchilari bir xil
        -- classId yuborsin (yoki NULL ga rozi bo'lsin) — aks holda sinf o'chadi.
        "class_id" = CASE WHEN q."class_id" IS NOT DISTINCT FROM EXCLUDED."class_id" THEN q."class_id" ELSE NULL END,
        "data" = CASE WHEN EXCLUDED."data" = '{}'::jsonb THEN q."data" ELSE EXCLUDED."data" END,
        "urgency" = CASE WHEN EXCLUDED."urgency" = 'NOW' THEN 'NOW'::"SchoolStaffPushUrgency" ELSE q."urgency" END,
        "status" = CASE WHEN EXCLUDED."urgency" = 'NOW' THEN 'PENDING'::"SchoolStaffPushStatus" ELSE q."status" END,
        "hold_reason" = CASE WHEN EXCLUDED."urgency" = 'NOW' THEN NULL ELSE q."hold_reason" END,
        "held_at" = CASE WHEN EXCLUDED."urgency" = 'NOW' THEN NULL ELSE q."held_at" END,
        "updated_at" = now()`;
  }

  /**
   * Hali yuborilmagan (PENDING / HELD) elementni olib tashlash — hodisa o'z-o'zidan hal bo'lganda (o'quvchi qaytdi, ziddiyat
   * yoki so'rov hal qilindi). Yuborilgan yoki yig'maga tushgani qoladi. Olib tashlanganlar soni.
   */
  async cancel(input: { staffId: string; dedupeKey: string }, db: Db = this.prisma): Promise<number> {
    const { count } = await db.schoolStaffPushQueue.deleteMany({
      where: { staffId: input.staffId, dedupeKey: input.dedupeKey, status: { in: ['PENDING', 'HELD'] } },
    });
    return count;
  }

  /**
   * Maktabdagi shu toifaning hali yuborilmagan elementlaridan faqat `keep` dagilari qoladi (xodim + kalit) — qolgani
   * eskirgan (masalan yo'qlama oynasi yopildi, tasdiqlandi yoki oluvchi almashdi). Olib tashlanganlar soni.
   */
  async retainOnly(
    input: { schoolId: string; kind: StaffPushKind; keep: ReadonlyArray<{ staffId: string; dedupeKey: string }> },
    db: Db = this.prisma,
  ): Promise<number> {
    const { count } = await db.schoolStaffPushQueue.deleteMany({
      where: {
        schoolId: input.schoolId,
        kind: input.kind,
        status: { in: ['PENDING', 'HELD'] },
        ...(input.keep.length > 0 && { NOT: input.keep.map((k) => ({ staffId: k.staffId, dedupeKey: k.dedupeKey })) }),
      },
    });
    return count;
  }
}
