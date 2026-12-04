-- TZ P12 (U01): «Parvoz Ustoz» ulanish kodlari. Faqat qo'shuvchi.
CREATE TYPE "SchoolActivationKind" AS ENUM ('FIRST', 'RESET');

CREATE TABLE "school_staff_activation_codes" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "lookup" TEXT NOT NULL,
    "secret_hash" TEXT NOT NULL,
    "kind" "SchoolActivationKind" NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "used_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_staff_activation_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "school_staff_activation_codes_lookup_key" ON "school_staff_activation_codes"("lookup");
CREATE INDEX "school_staff_activation_codes_staff_id_idx" ON "school_staff_activation_codes"("staff_id");
CREATE INDEX "school_staff_activation_codes_created_at_idx" ON "school_staff_activation_codes"("created_at");

ALTER TABLE "school_staff_activation_codes" ADD CONSTRAINT "school_staff_activation_codes_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "school_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
