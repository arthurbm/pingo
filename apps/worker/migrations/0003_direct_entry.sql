-- The browser that uses a login, by the name of its Session. NULL until the
-- first request after Google, and for logins from before this. See
-- src/browser-owners.ts.
ALTER TABLE "session" ADD COLUMN "browser" TEXT;

-- Whose object answers a browser that has no login: a work browser, which never
-- has one, and a personal one that still has to hear that its access ended.
CREATE TABLE "browser_owner" (
  "session" TEXT NOT NULL PRIMARY KEY,
  "owner" TEXT NOT NULL,
  "forget_at" INTEGER NOT NULL
);

-- What work computers ask for, before anyone knows whose they are. A browser
-- has one at most. "owner" is who is approving or refused it.
CREATE TABLE "work_request" (
  "session" TEXT NOT NULL PRIMARY KEY,
  "id" TEXT NOT NULL UNIQUE,
  "code" TEXT NOT NULL UNIQUE,
  "number" TEXT NOT NULL,
  "name" TEXT,
  "system" TEXT,
  "expires_at" INTEGER NOT NULL,
  "owner" TEXT,
  "approved_at" INTEGER,
  "refused_at" INTEGER
);

-- Tries of something limited. "key" is a keyed hash, so it names nobody.
CREATE TABLE "attempt" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "count" INTEGER NOT NULL,
  "until" INTEGER NOT NULL
);

-- Email PINs are gone, and "pin_limit" with them. It stays, as does
-- "signInMethod", because the Worker that is live while this runs uses both. A
-- later migration can drop the table. The column still tells the PIN logins of
-- work browsers from before this apart, until the last of them expires.
