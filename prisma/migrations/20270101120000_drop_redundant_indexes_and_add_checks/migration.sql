-- Drop redundant single-column B-tree indexes already covered by UNIQUE or leading compound indexes.
DROP INDEX IF EXISTS "subscribers_email_idx";
DROP INDEX IF EXISTS "subscribers_status_idx";
DROP INDEX IF EXISTS "consent_logs_email_idx";

-- Add non-blocking CHECK constraints (NOT VALID skips immediate table scan while enforcing on all new/updated rows).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'subscribers_email_not_blank_chk'
  ) THEN
    ALTER TABLE "subscribers"
      ADD CONSTRAINT "subscribers_email_not_blank_chk"
      CHECK (length(trim("email")) > 0) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'subscribers_unsub_token_not_blank_chk'
  ) THEN
    ALTER TABLE "subscribers"
      ADD CONSTRAINT "subscribers_unsub_token_not_blank_chk"
      CHECK (length(trim("unsubToken")) > 0) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'consent_logs_email_not_blank_chk'
  ) THEN
    ALTER TABLE "consent_logs"
      ADD CONSTRAINT "consent_logs_email_not_blank_chk"
      CHECK (length(trim("email")) > 0) NOT VALID;
  END IF;
END $$;
