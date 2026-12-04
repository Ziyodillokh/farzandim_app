-- TZ U08 (P22): xodim hisobini o'chirish so'rovi va anonimlashtirish. Faqat qo'shuvchi.
ALTER TABLE "school_staff"
  ADD COLUMN "deletion_requested_at" TIMESTAMP(3),
  ADD COLUMN "anonymized_at" TIMESTAMP(3);

-- Anonimlashtirish (TZ U08): xodimning amallari va u haqidagi jurnal yozuvlari maktab jurnalini to'liq o'qimasdan topiladi.
CREATE INDEX "school_audit_logs_school_id_actor_id_idx" ON "school_audit_logs"("school_id", "actor_id");
CREATE INDEX "school_audit_logs_school_id_entity_id_idx" ON "school_audit_logs"("school_id", "entity_id");
