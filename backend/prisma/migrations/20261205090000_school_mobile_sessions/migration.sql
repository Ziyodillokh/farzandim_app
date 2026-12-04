-- TZ P11 (U03–U05): «Parvoz Ustoz» mobil sessiyasi — qurilma kaliti va ma'lumoti, o'quv yili oxiri chegarasi,
-- refresh nonce'lari. Faqat qo'shuvchi: mavjud (WEB) sessiyalarda yangi ustunlar null.
ALTER TABLE "school_staff_sessions"
  ADD COLUMN "device_public_key" TEXT,
  ADD COLUMN "device_name" TEXT,
  ADD COLUMN "device_platform" TEXT,
  ADD COLUMN "app_version" TEXT,
  ADD COLUMN "absolute_expires_at" TIMESTAMP(3);

CREATE TABLE "school_mobile_refresh_nonces" (
    "session_id" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_mobile_refresh_nonces_pkey" PRIMARY KEY ("session_id","nonce")
);

CREATE INDEX "school_mobile_refresh_nonces_created_at_idx" ON "school_mobile_refresh_nonces"("created_at");

ALTER TABLE "school_mobile_refresh_nonces" ADD CONSTRAINT "school_mobile_refresh_nonces_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "school_staff_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
