-- TZ P06: xodim sessiyasining mijozi — panel (WEB) yoki «Parvoz Ustoz» ilovasi (MOBILE). Faqat qo'shuvchi;
-- mavjud sessiyalar WEB bo'ladi.
CREATE TYPE "SchoolSessionChannel" AS ENUM ('WEB', 'MOBILE');

ALTER TABLE "school_staff_sessions" ADD COLUMN "channel" "SchoolSessionChannel" NOT NULL DEFAULT 'WEB';
