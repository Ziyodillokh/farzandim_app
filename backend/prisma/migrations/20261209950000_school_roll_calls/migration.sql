-- TZ U37–U40 (P29a, Q02): 1-dars yo'qlamasi, «kelmadi» rejimi, «darsda yo'q» ziddiyati.
CREATE TYPE "SchoolAbsenceMode" AS ENUM ('AUTO', 'SHADOW', 'ROLLCALL');
CREATE TYPE "SchoolRollCallOutcome" AS ENUM ('IN_CLASS', 'LATE', 'ABSENT', 'NOT_IN_CLASS', 'EXCUSED');
ALTER TYPE "SchoolAttendanceConflictKind" ADD VALUE IF NOT EXISTS 'NOT_IN_CLASS';

ALTER TABLE "schools"
  ADD COLUMN "absence_mode" "SchoolAbsenceMode" NOT NULL DEFAULT 'AUTO',
  ADD COLUMN "roll_call_window_minutes" INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN "absence_mode_changed_at" TIMESTAMP(3);

CREATE TABLE "school_roll_calls" (
  "id" TEXT NOT NULL,
  "school_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "period_no" INTEGER NOT NULL,
  "lesson_start" TEXT NOT NULL,
  "mode" "SchoolAbsenceMode" NOT NULL,
  "taken_by_id" TEXT NOT NULL,
  "taken_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_roll_calls_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "school_roll_calls_class_id_date_key" ON "school_roll_calls"("class_id", "date");
CREATE INDEX "school_roll_calls_school_id_date_idx" ON "school_roll_calls"("school_id", "date");
ALTER TABLE "school_roll_calls" ADD CONSTRAINT "school_roll_calls_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "school_roll_call_marks" (
  "roll_call_id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "entered" BOOLEAN NOT NULL,
  "outcome" "SchoolRollCallOutcome" NOT NULL,
  CONSTRAINT "school_roll_call_marks_pkey" PRIMARY KEY ("roll_call_id", "student_id")
);
CREATE INDEX "school_roll_call_marks_student_id_idx" ON "school_roll_call_marks"("student_id");
ALTER TABLE "school_roll_call_marks" ADD CONSTRAINT "school_roll_call_marks_roll_call_id_fkey" FOREIGN KEY ("roll_call_id") REFERENCES "school_roll_calls"("id") ON DELETE CASCADE ON UPDATE CASCADE;
