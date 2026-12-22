-- How each login was made, which decides what it can ever be allowed. Every
-- session from before email PINs came from Google. See src/session.ts.
ALTER TABLE "session" ADD COLUMN "signInMethod" TEXT NOT NULL DEFAULT 'google';

-- How many PINs were asked for in the current hour. "key" is a keyed hash of an
-- address or of a client, so it names nobody.
CREATE TABLE "pin_limit" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "since" INTEGER NOT NULL,
  "count" INTEGER NOT NULL
);
