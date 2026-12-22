-- The owner deleted the account, and no object answers this browser any more.
-- The Worker tells it so, and it erases what it keeps. See src/departure.ts.
ALTER TABLE "browser_owner" ADD COLUMN "account_ended" INTEGER NOT NULL DEFAULT 0;
