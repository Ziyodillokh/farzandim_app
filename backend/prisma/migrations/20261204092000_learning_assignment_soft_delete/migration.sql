-- TZ P03: topshiriqni yumshoq o'chirish — o'chirilgan vaqt va kim o'chirgani. Faqat qo'shuvchi.
ALTER TABLE "school_learning_assignments" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "school_learning_assignments" ADD COLUMN "deleted_by_id" TEXT;
