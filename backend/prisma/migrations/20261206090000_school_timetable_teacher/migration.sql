-- TZ P16: dars jadvalidagi darsning o'qituvchisi — faqat qo'lda bog'lash (pin) saqlanadi; avtomatik moslash
-- o'qishda faol dars yuklamalaridan hisoblanadi. Mavjud qatorlar o'zgarmaydi (teacher_pinned = false).

-- AlterTable
ALTER TABLE "school_timetable_lessons" ADD COLUMN     "teacher_pinned" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "teacher_staff_id" TEXT;

-- CreateIndex
CREATE INDEX "school_timetable_lessons_school_id_teacher_staff_id_idx" ON "school_timetable_lessons"("school_id", "teacher_staff_id");

-- AddForeignKey
ALTER TABLE "school_timetable_lessons" ADD CONSTRAINT "school_timetable_lessons_teacher_staff_id_fkey" FOREIGN KEY ("teacher_staff_id") REFERENCES "school_staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
