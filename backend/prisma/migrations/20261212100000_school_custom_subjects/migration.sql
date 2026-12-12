-- Maktabning o'z fanlari (lug'atda yo'q: «Arab tili», «Robototexnika»): panelda fan ro'yxatining pastiga qo'shiladi.
-- Dars yuklamasida `subject = 'OTHER'` + `custom_subject_id`; ishlatilayotgan fanni o'chirib bo'lmaydi (RESTRICT).
CREATE TABLE "school_custom_subjects" (
  "id" TEXT NOT NULL,
  "school_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "name_key" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by_id" TEXT,
  CONSTRAINT "school_custom_subjects_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "school_custom_subjects_school_id_name_key_key" ON "school_custom_subjects"("school_id", "name_key");
ALTER TABLE "school_custom_subjects" ADD CONSTRAINT "school_custom_subjects_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "school_teaching_assignments" ADD COLUMN "custom_subject_id" TEXT;
CREATE INDEX "school_teaching_assignments_custom_subject_id_idx" ON "school_teaching_assignments"("custom_subject_id");
ALTER TABLE "school_teaching_assignments" ADD CONSTRAINT "school_teaching_assignments_custom_subject_id_fkey" FOREIGN KEY ("custom_subject_id") REFERENCES "school_custom_subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
