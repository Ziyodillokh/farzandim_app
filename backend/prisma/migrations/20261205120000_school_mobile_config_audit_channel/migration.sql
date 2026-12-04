-- TZ U09, P22: «Parvoz Ustoz» maktab bo'yicha o'chirish kaliti va audit kanali / sessiyasi. Faqat qo'shuvchi.
ALTER TABLE "schools" ADD COLUMN "ustoz_enabled" BOOLEAN NOT NULL DEFAULT true;

CREATE TYPE "SchoolAuditChannel" AS ENUM ('PANEL', 'MOBILE', 'SYSTEM');

ALTER TABLE "school_audit_logs"
  ADD COLUMN "channel" "SchoolAuditChannel",
  ADD COLUMN "session_id" TEXT;
