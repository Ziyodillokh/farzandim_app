-- «Parvoz Gate» — kirish nuqtasi qurilmalari (USB NFC o'qigichlar ulangan doim yoniq kompyuter). Faqat qo'shuvchi.
CREATE TABLE "school_gate_devices" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "owner_staff_id" TEXT NOT NULL,
    "token_hash" TEXT,
    "pair_code_hash" TEXT,
    "pair_code_expires_at" TIMESTAMP(3),
    "paired_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "last_seen_at" TIMESTAMP(3),
    "last_tap_at" TIMESTAMP(3),
    "last_ip" TEXT,
    "hostname" TEXT,
    "version" TEXT,
    "status" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_gate_devices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "school_gate_devices_token_hash_key" ON "school_gate_devices"("token_hash");
CREATE UNIQUE INDEX "school_gate_devices_pair_code_hash_key" ON "school_gate_devices"("pair_code_hash");
CREATE INDEX "school_gate_devices_school_id_idx" ON "school_gate_devices"("school_id");

ALTER TABLE "school_gate_devices" ADD CONSTRAINT "school_gate_devices_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "school_gate_devices" ADD CONSTRAINT "school_gate_devices_owner_staff_id_fkey" FOREIGN KEY ("owner_staff_id") REFERENCES "school_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
