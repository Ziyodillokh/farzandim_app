-- TZ P10: xodim yozish so'rovlarining Idempotency-Key ombori (48 soat). Faqat qo'shuvchi.
CREATE TABLE "school_idempotency_keys" (
    "id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "status_code" INTEGER,
    "response" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_idempotency_keys_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "school_idempotency_keys_created_at_idx" ON "school_idempotency_keys"("created_at");

CREATE UNIQUE INDEX "school_idempotency_keys_staff_id_key_key" ON "school_idempotency_keys"("staff_id", "key");

ALTER TABLE "school_idempotency_keys" ADD CONSTRAINT "school_idempotency_keys_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "school_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
