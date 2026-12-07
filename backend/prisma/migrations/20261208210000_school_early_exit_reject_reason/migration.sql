-- TZ P21 (U32): erta ketishni rad etishning tayyor sababi (ota-onaga ko'rsatiladi).
CREATE TYPE "EarlyExitRejectReason" AS ENUM ('PICKUP_UNVERIFIED', 'CALL_SCHOOL', 'IMPORTANT_LESSON', 'TIME_UNSUITABLE');

ALTER TABLE "school_early_exits" ADD COLUMN "reject_reason" "EarlyExitRejectReason";
