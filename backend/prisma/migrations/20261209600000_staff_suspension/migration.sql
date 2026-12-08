-- TZ R5 (U58): «Vaqtincha to'xtatish» sababi va vaqti (xodim varag'ida; auditda ham).
ALTER TABLE "school_staff" ADD COLUMN "suspended_reason" TEXT,
ADD COLUMN "suspended_at" TIMESTAMP(3);
