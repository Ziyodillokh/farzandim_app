-- TZ U52: telefonda rahbar rejimi faqat 2FA bilan ochilgan MOBILE sessiyada.
ALTER TABLE "school_staff_sessions" ADD COLUMN "mfa_at" TIMESTAMP(3);
