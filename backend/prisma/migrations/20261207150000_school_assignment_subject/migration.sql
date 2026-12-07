-- TZ U20–U21 (P20): uy ishida fan (o'qituvchi ilovasidan) va oxirgi tahrir vaqti; 1–4-sinflarda yozma uy ishi maktab
-- yoqmaguncha o'chiq. Mavjud ma'lumot o'zgarmaydi (eski topshiriqlarda fan va tahrir — NULL; maktablarda — o'chiq).

-- AlterTable
ALTER TABLE "schools" ADD COLUMN     "primary_homework" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "school_learning_assignments" ADD COLUMN     "subject_key" "SchoolSubjectKey",
ADD COLUMN     "updated_at" TIMESTAMP(3);
