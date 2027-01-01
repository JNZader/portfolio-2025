-- Validate the non-blank CHECK constraints added with NOT VALID in 20270101120000.
ALTER TABLE "subscribers" VALIDATE CONSTRAINT "subscribers_email_not_blank_chk";
ALTER TABLE "subscribers" VALIDATE CONSTRAINT "subscribers_unsub_token_not_blank_chk";
ALTER TABLE "consent_logs" VALIDATE CONSTRAINT "consent_logs_email_not_blank_chk";

-- Normalize any historical rows before validating state-transition invariants.
UPDATE "subscribers"
SET "unsubscribedAt" = COALESCE("unsubscribedAt", "consentDate", "subscribedAt")
WHERE "status" = 'UNSUBSCRIBED'::"SubscriptionStatus" AND "unsubscribedAt" IS NULL;

UPDATE "subscribers"
SET "confirmedAt" = COALESCE("confirmedAt", "consentDate", "subscribedAt"),
    "consentGiven" = true
WHERE "status" = 'ACTIVE'::"SubscriptionStatus"
  AND ("confirmedAt" IS NULL OR "consentGiven" = false);

-- Add and validate subscriber state-transition invariants without blocking writes on add.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'subscribers_active_confirmed_chk'
  ) THEN
    ALTER TABLE "subscribers"
      ADD CONSTRAINT "subscribers_active_confirmed_chk"
      CHECK (
        "status" <> 'ACTIVE'::"SubscriptionStatus"
        OR ("confirmedAt" IS NOT NULL AND "consentGiven" = true)
      ) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'subscribers_unsubscribed_at_chk'
  ) THEN
    ALTER TABLE "subscribers"
      ADD CONSTRAINT "subscribers_unsubscribed_at_chk"
      CHECK (
        "status" <> 'UNSUBSCRIBED'::"SubscriptionStatus"
        OR "unsubscribedAt" IS NOT NULL
      ) NOT VALID;
  END IF;
END $$;

ALTER TABLE "subscribers" VALIDATE CONSTRAINT "subscribers_active_confirmed_chk";
ALTER TABLE "subscribers" VALIDATE CONSTRAINT "subscribers_unsubscribed_at_chk";
