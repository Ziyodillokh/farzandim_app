-- Karta QR'i: maktabning ochiq sahifasi (additive, mavjud qatorlar o'zgarmaydi).
ALTER TABLE "schools" ADD COLUMN "public_id" TEXT;
ALTER TABLE "schools" ADD COLUMN "public_page" JSONB;

CREATE UNIQUE INDEX "schools_public_id_key" ON "schools"("public_id");
