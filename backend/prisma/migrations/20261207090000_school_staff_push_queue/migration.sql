-- TZ P18 (U41–U43): xodim pushlarini yetkazish — maktab sokin soatlari siyosati, o'qituvchining shaxsiy sozlamasi va
-- push navbati (dispetcher har daqiqada: darhol / joriy dars tugaganda / ertalabki yig'ma; kunlik chegara).
-- Mavjud ma'lumot o'zgarmaydi: siyosati yo'q maktabda standart amal qiladi.

-- CreateEnum
CREATE TYPE "SchoolStaffPushUrgency" AS ENUM ('NOW', 'NEXT_BREAK');

-- CreateEnum
CREATE TYPE "SchoolStaffPushStatus" AS ENUM ('PENDING', 'HELD', 'SENT', 'DIGESTED', 'DROPPED');

-- CreateEnum
CREATE TYPE "SchoolStaffPushHold" AS ENUM ('QUIET', 'CAP');

-- AlterTable
ALTER TABLE "school_staff" ADD COLUMN     "notify_prefs" JSONB;

-- CreateTable
CREATE TABLE "school_notify_policies" (
    "school_id" TEXT NOT NULL,
    "quiet_from" TEXT NOT NULL DEFAULT '19:00',
    "quiet_to" TEXT NOT NULL DEFAULT '07:30',
    "quiet_sunday" BOOLEAN NOT NULL DEFAULT true,
    "quiet_holidays" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_staff_id" TEXT,

    CONSTRAINT "school_notify_policies_pkey" PRIMARY KEY ("school_id")
);

-- CreateTable
CREATE TABLE "school_staff_push_queue" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "urgency" "SchoolStaffPushUrgency" NOT NULL,
    "class_id" TEXT,
    "dedupe_key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "data" JSONB NOT NULL DEFAULT '{}',
    "status" "SchoolStaffPushStatus" NOT NULL DEFAULT 'PENDING',
    "hold_reason" "SchoolStaffPushHold",
    "held_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "school_staff_push_queue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "school_staff_push_queue_status_school_id_idx" ON "school_staff_push_queue"("status", "school_id");

-- CreateIndex
CREATE INDEX "school_staff_push_queue_staff_id_status_sent_at_idx" ON "school_staff_push_queue"("staff_id", "status", "sent_at");

-- AddForeignKey
ALTER TABLE "school_notify_policies" ADD CONSTRAINT "school_notify_policies_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_staff_push_queue" ADD CONSTRAINT "school_staff_push_queue_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_staff_push_queue" ADD CONSTRAINT "school_staff_push_queue_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "school_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Ochiq (PENDING / HELD) elementlar orasida bitta xodim × dedupeKey — takrorlar birlashtiriladi (U43).
CREATE UNIQUE INDEX "school_staff_push_queue_open_dedupe_key" ON "school_staff_push_queue"("staff_id", "dedupe_key") WHERE "status" IN ('PENDING', 'HELD');
