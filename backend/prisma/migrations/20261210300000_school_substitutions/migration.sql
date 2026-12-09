-- TZ U37, Q03 (P29c): dars o'rinbosarlari (1-dars yo'qlamasini o'rinbosar oladi) va «darsda yo'q» ziddiyati bo'yicha
-- ota-onaga 15 daqiqadan keyingi bir martalik xabar.
CREATE TABLE "school_substitutions" (
  "id" TEXT NOT NULL,
  "school_id" TEXT NOT NULL,
  "class_id" TEXT NOT NULL,
  "date" TEXT NOT NULL,
  "period_no" INTEGER NOT NULL,
  "staff_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "school_substitutions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "school_substitutions_class_id_date_period_no_key" ON "school_substitutions"("class_id", "date", "period_no");
CREATE INDEX "school_substitutions_school_id_date_idx" ON "school_substitutions"("school_id", "date");
CREATE INDEX "school_substitutions_staff_id_date_idx" ON "school_substitutions"("staff_id", "date");
ALTER TABLE "school_substitutions" ADD CONSTRAINT "school_substitutions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_substitutions" ADD CONSTRAINT "school_substitutions_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "school_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_substitutions" ADD CONSTRAINT "school_substitutions_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "school_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "school_attendance_conflicts" ADD COLUMN "parent_notified_at" TIMESTAMP(3);
CREATE INDEX "school_attendance_conflicts_date_status_idx" ON "school_attendance_conflicts"("date", "status");
