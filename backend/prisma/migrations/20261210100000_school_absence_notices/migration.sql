-- «Sababli» arizalar (TZ U35, P30): ota-ona yuboradi, sinf rahbari tasdiqlaydi / rad etadi.
-- CreateEnum
CREATE TYPE "AbsenceNoticeReason" AS ENUM ('ILLNESS', 'FAMILY', 'OTHER');

-- CreateEnum
CREATE TYPE "AbsenceNoticeStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED');

-- CreateTable
CREATE TABLE "school_absence_notices" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "class_id" TEXT,
    "from_date" TEXT NOT NULL,
    "to_date" TEXT NOT NULL,
    "reason" "AbsenceNoticeReason" NOT NULL,
    "note" TEXT,
    "status" "AbsenceNoticeStatus" NOT NULL DEFAULT 'PENDING',
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_by_user_id" TEXT,
    "submitted_by_guardian_id" TEXT,
    "decided_at" TIMESTAMP(3),
    "decided_by_staff_id" TEXT,
    "decided_by_homeroom" BOOLEAN,
    "reject_reason" TEXT,
    "certificate_seen_at" TIMESTAMP(3),
    "certificate_seen_by_staff_id" TEXT,

    CONSTRAINT "school_absence_notices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "school_absence_notices_school_id_status_idx" ON "school_absence_notices"("school_id", "status");

-- CreateIndex
CREATE INDEX "school_absence_notices_student_id_from_date_idx" ON "school_absence_notices"("student_id", "from_date");

-- CreateIndex
CREATE INDEX "school_absence_notices_status_to_date_idx" ON "school_absence_notices"("status", "to_date");

-- AddForeignKey
ALTER TABLE "school_absence_notices" ADD CONSTRAINT "school_absence_notices_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_absence_notices" ADD CONSTRAINT "school_absence_notices_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "school_students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

