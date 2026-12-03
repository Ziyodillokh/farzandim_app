-- Xodim kartalari partiyasi (bosmaxona navbati): faqat yangi jadval — mavjud ma'lumotga tegilmaydi.
-- CreateTable
CREATE TABLE "school_staff_card_reservations" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_staff_card_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "school_staff_card_reservations_staff_id_key" ON "school_staff_card_reservations"("staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "school_staff_card_reservations_number_key" ON "school_staff_card_reservations"("number");

-- CreateIndex
CREATE INDEX "school_staff_card_reservations_school_id_idx" ON "school_staff_card_reservations"("school_id");

-- AddForeignKey
ALTER TABLE "school_staff_card_reservations" ADD CONSTRAINT "school_staff_card_reservations_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_staff_card_reservations" ADD CONSTRAINT "school_staff_card_reservations_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "school_staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

