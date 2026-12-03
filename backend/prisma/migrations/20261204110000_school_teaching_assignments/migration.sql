-- TZ P14 + P15: dars yuklamasi (fan o'qituvchisi vakolatining yagona manbai) va maktab fanlari lug'ati. Faqat qo'shuvchi:
-- mavjud jadvallar o'zgarmaydi.
CREATE TYPE "SchoolSubjectKey" AS ENUM ('PRIMARY', 'NATIVE', 'LITERATURE', 'UZBEK', 'RUSSIAN', 'ENGLISH', 'FOREIGN_OTHER', 'MATH', 'ALGEBRA', 'GEOMETRY', 'PHYSICS', 'CHEMISTRY', 'BIOLOGY', 'GEOGRAPHY', 'HISTORY', 'LAW', 'EDUCATION', 'INFORMATICS', 'TECHNOLOGY', 'MUSIC', 'ART', 'DRAWING', 'PHYSICAL_EDUCATION', 'DEFENSE', 'ECONOMICS', 'OTHER');

CREATE TABLE "school_teaching_assignments" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "subject" "SchoolSubjectKey",
    "group_name" TEXT,
    "starts_on" TEXT NOT NULL,
    "ends_on" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT,

    CONSTRAINT "school_teaching_assignments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "school_teaching_assignments_school_id_class_id_idx" ON "school_teaching_assignments"("school_id", "class_id");

CREATE INDEX "school_teaching_assignments_staff_id_idx" ON "school_teaching_assignments"("staff_id");

ALTER TABLE "school_teaching_assignments" ADD CONSTRAINT "school_teaching_assignments_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "school_teaching_assignments" ADD CONSTRAINT "school_teaching_assignments_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "school_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "school_teaching_assignments" ADD CONSTRAINT "school_teaching_assignments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "school_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: bugungi xodim–sinf bog'lanishlari (school_staff_classes) — xodim o'sha sinfning rahbari bo'lmasa — fan
-- hali belgilanmagan dars yuklamasiga aylanadi. Rahbarlik `school_classes.homeroom_staff_id` da qoladi. Id — (xodim,
-- sinf) dan aniq hosila (kengaytmasiz, qayta ishga tushirish xavfsiz), boshlanish — xodim yaratilgan kun (Toshkent).
INSERT INTO "school_teaching_assignments" ("id", "school_id", "staff_id", "class_id", "subject", "starts_on", "created_at")
SELECT
  substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-' || substr(h, 13, 4) || '-' || substr(h, 17, 4) || '-' || substr(h, 21, 12),
  s."school_id",
  sc."staff_id",
  sc."class_id",
  NULL,
  to_char(s."created_at" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD'),
  CURRENT_TIMESTAMP
FROM (
  SELECT "staff_id", "class_id", md5('teaching:' || "staff_id" || ':' || "class_id") AS h FROM "school_staff_classes"
) sc
JOIN "school_staff" s ON s."id" = sc."staff_id"
JOIN "school_classes" c ON c."id" = sc."class_id"
WHERE c."homeroom_staff_id" IS DISTINCT FROM sc."staff_id"
ON CONFLICT ("id") DO NOTHING;
