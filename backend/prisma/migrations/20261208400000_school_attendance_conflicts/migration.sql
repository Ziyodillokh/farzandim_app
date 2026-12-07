-- TZ P21 (U31, U32): davomat ziddiyatlari navbati va erta ketish eskalatsiyasi vaqti.
-- CreateEnum
CREATE TYPE "SchoolAttendanceConflictKind" AS ENUM ('EXCUSED_ARRIVAL', 'ABSENT_ARRIVAL', 'STEPPED_OUT');

-- CreateEnum
CREATE TYPE "SchoolAttendanceConflictStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateEnum
CREATE TYPE "SchoolAttendanceConflictResolution" AS ENUM ('CONFIRMED', 'CHANGED', 'RETURNED');

-- AlterTable
ALTER TABLE "school_early_exits" ADD COLUMN     "escalated_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "school_attendance_conflicts" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "class_id" TEXT,
    "date" TEXT NOT NULL,
    "kind" "SchoolAttendanceConflictKind" NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "time" TEXT NOT NULL,
    "status" "SchoolAttendanceConflictStatus" NOT NULL DEFAULT 'OPEN',
    "resolution" "SchoolAttendanceConflictResolution",
    "resolved_by_staff_id" TEXT,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "school_attendance_conflicts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "school_attendance_conflicts_school_id_date_status_idx" ON "school_attendance_conflicts"("school_id", "date", "status");

-- CreateIndex
CREATE INDEX "school_attendance_conflicts_student_id_date_idx" ON "school_attendance_conflicts"("student_id", "date");

-- AddForeignKey
ALTER TABLE "school_attendance_conflicts" ADD CONSTRAINT "school_attendance_conflicts_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_attendance_conflicts" ADD CONSTRAINT "school_attendance_conflicts_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "school_students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "school_early_exits_date_status_idx" ON "school_early_exits"("date", "status");
