-- School Mode: dars vaqtida kamerani bloklash (Android bola ilovasi — kamera ilovalari va boshqa
-- ilovada ochilgan kamera). Standart o'chiq: mavjud maktablarda xulq o'zgarmaydi.
ALTER TABLE "school_mode_policies" ADD COLUMN "block_camera" BOOLEAN NOT NULL DEFAULT false;
