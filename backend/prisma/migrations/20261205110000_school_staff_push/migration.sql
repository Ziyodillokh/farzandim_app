-- TZ P17: «Parvoz Ustoz» xodim pushi — sessiyaga bog'langan FCM tokeni va xodim tili. Faqat qo'shuvchi.
ALTER TABLE "school_staff" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'uz';

ALTER TABLE "school_staff_sessions" ADD COLUMN "push_token" TEXT;

CREATE INDEX "school_staff_sessions_push_token_idx" ON "school_staff_sessions"("push_token");
