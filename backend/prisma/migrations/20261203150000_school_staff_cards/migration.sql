-- Xodim NFC kartalari va ish kuni (tabel): faqat yangi jadvallar va ustunlar — mavjud ma'lumotga tegilmaydi.
-- CreateEnum
CREATE TYPE "SchoolStaffDayStatus" AS ENUM ('PRESENT', 'LATE', 'EXCUSED');

-- AlterTable
ALTER TABLE "schools" ADD COLUMN     "staff_arrival_lead_minutes" INTEGER NOT NULL DEFAULT 15;

-- AlterTable
ALTER TABLE "school_card_taps" ADD COLUMN     "holder_staff_id" TEXT;

-- CreateTable
CREATE TABLE "school_staff_cards" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "uid" TEXT NOT NULL,
    "kind" "SchoolCardKind" NOT NULL,
    "number" TEXT NOT NULL,
    "status" "SchoolCardStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_counter" INTEGER,
    "last_tap_at" TIMESTAMP(3),
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "blocked_at" TIMESTAMP(3),
    "blocked_reason" TEXT,

    CONSTRAINT "school_staff_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_staff_days" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "status" "SchoolStaffDayStatus" NOT NULL,
    "in_at" TEXT,
    "out_at" TEXT,
    "last_in_at" TEXT,
    "late_minutes" INTEGER NOT NULL DEFAULT 0,
    "source" "AttendanceSource" NOT NULL,
    "excuse" TEXT,
    "note" TEXT,
    "updated_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "school_staff_days_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "school_staff_cards_staff_id_idx" ON "school_staff_cards"("staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_staff_cards_school_id_uid_key" ON "school_staff_cards"("school_id", "uid");

-- CreateIndex
CREATE UNIQUE INDEX "school_staff_cards_number_key" ON "school_staff_cards"("number");

-- CreateIndex
CREATE INDEX "school_staff_days_school_id_date_idx" ON "school_staff_days"("school_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "school_staff_days_staff_id_date_key" ON "school_staff_days"("staff_id", "date");

-- AddForeignKey
ALTER TABLE "school_staff_cards" ADD CONSTRAINT "school_staff_cards_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_staff_cards" ADD CONSTRAINT "school_staff_cards_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "school_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_staff_days" ADD CONSTRAINT "school_staff_days_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_staff_days" ADD CONSTRAINT "school_staff_days_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "school_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

