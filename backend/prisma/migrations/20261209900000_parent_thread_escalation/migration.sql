-- TZ U16, U55: «Rahbariyatga bildirish» — adresat suhbatni direktor bilan ulashadi.
ALTER TABLE "school_parent_threads" ADD COLUMN "escalated_at" TIMESTAMP(3);
CREATE INDEX "school_parent_threads_school_id_escalated_at_idx" ON "school_parent_threads"("school_id", "escalated_at");
