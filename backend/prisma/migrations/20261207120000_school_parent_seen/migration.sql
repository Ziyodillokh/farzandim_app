-- TZ U17 (P19): xodim ota-ona suhbatini sokin vaqtda o'qisa, «ko'rildi» belgisi ota-onaga faqat sokin vaqt tugagach
-- ko'rinadi. Mavjud qatorlar o'zgarmaydi (ikkala ustun NULL — darhol ko'rinadi).

-- AlterTable
ALTER TABLE "school_parent_threads" ADD COLUMN     "staff_read_shown_at" TIMESTAMP(3),
ADD COLUMN     "staff_read_visible_at" TIMESTAMP(3);
