-- TZ P02: oxirgi qabul qilingan TOTP kodining 30 soniyalik qadami — bitta kod ikkinchi marta o'tmaydi. Faqat qo'shuvchi.
ALTER TABLE "school_staff" ADD COLUMN "totp_last_step" INTEGER;
