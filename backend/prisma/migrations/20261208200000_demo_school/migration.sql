-- TZ P23: «Namuna maktabi» demo maktabi va do'kon tekshiruvchilari hisoblari.
ALTER TABLE "schools" ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "school_staff" ADD COLUMN "store_reviewer" BOOLEAN NOT NULL DEFAULT false;
