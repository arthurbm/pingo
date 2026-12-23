import { SqliteMigrator } from "@effect/sql-sqlite-do";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";

/**
 * The schema of each owner's database. An object applies what it is missing
 * when it wakes, so never edit an entry that was deployed: add the next number.
 * Number 1 was a placeholder that only local databases have.
 */
export const migrations = SqliteMigrator.layer({
  loader: SqliteMigrator.fromRecord({
    "0002_notes": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`CREATE TABLE notes (
        id TEXT PRIMARY KEY,
        revision INTEGER NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        edited_at INTEGER NOT NULL
      ) WITHOUT ROWID`;
      yield* sql`CREATE TABLE note_writes (
        note_id TEXT NOT NULL,
        operation_id TEXT NOT NULL,
        revision INTEGER NOT NULL,
        edited_at INTEGER NOT NULL,
        PRIMARY KEY (note_id, operation_id)
      ) WITHOUT ROWID`;
    }),
    "0003_trusted_browsers": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      // At most one row, which outlives every browser.
      yield* sql`CREATE TABLE activation (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        activated_at INTEGER NOT NULL,
        recovery_hash TEXT NOT NULL,
        recovery_salt TEXT NOT NULL,
        recovery_stored_at INTEGER
      )`;
      yield* sql`CREATE TABLE trusted_browsers (
        id TEXT PRIMARY KEY,
        trusted_at INTEGER NOT NULL
      ) WITHOUT ROWID`;
    }),
    "0004_browser_access": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`ALTER TABLE trusted_browsers ADD COLUMN name TEXT`;
      yield* sql`ALTER TABLE trusted_browsers ADD COLUMN system TEXT`;
      yield* sql`ALTER TABLE trusted_browsers
        ADD COLUMN last_used_at INTEGER NOT NULL DEFAULT 0`;
      yield* sql`UPDATE trusted_browsers SET last_used_at = trusted_at`;
      // Tries of the recovery code since a moment, to limit them.
      yield* sql`ALTER TABLE activation
        ADD COLUMN recovery_tries INTEGER NOT NULL DEFAULT 0`;
      yield* sql`ALTER TABLE activation
        ADD COLUMN recovery_tries_since INTEGER NOT NULL DEFAULT 0`;
      // The last request of each browser that is not trusted.
      yield* sql`CREATE TABLE access_requests (
        browser TEXT PRIMARY KEY,
        id TEXT NOT NULL UNIQUE,
        number TEXT NOT NULL,
        name TEXT,
        system TEXT,
        requested_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        refused_at INTEGER
      ) WITHOUT ROWID`;
      // Browsers that lost their access and still have to hear about it.
      yield* sql`CREATE TABLE ended_browsers (
        id TEXT PRIMARY KEY,
        ended_at INTEGER NOT NULL
      ) WITHOUT ROWID`;
    }),
    "0005_collections": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`CREATE TABLE collections (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        created_at INTEGER NOT NULL
      ) WITHOUT ROWID`;
      // NULL is the Inbox, where every note from before this one is.
      yield* sql`ALTER TABLE notes ADD COLUMN collection_id TEXT`;
      // What each Restricted Session may see. `collections` is a JSON array, so
      // that a grant is one row and removing it leaves nothing behind.
      yield* sql`CREATE TABLE grants (
        session TEXT PRIMARY KEY,
        collections TEXT NOT NULL,
        granted_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        name TEXT,
        system TEXT,
        last_used_at INTEGER NOT NULL
      ) WITHOUT ROWID`;
    }),
    "0006_holds": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      // Notes that just entered a Collection. See `hold.ts`. One that was there
      // before this has no hold and stays visible. `from_collections` is a JSON
      // array of Collections, with null for the Inbox.
      yield* sql`CREATE TABLE holds (
        note_id TEXT PRIMARY KEY,
        from_collections TEXT NOT NULL,
        since INTEGER NOT NULL,
        until INTEGER NOT NULL
      ) WITHOUT ROWID`;
    }),
    "0007_arrivals": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      // Until when each browser was told of the ones that arrived. Whoever was
      // here before this is no news.
      yield* sql`ALTER TABLE trusted_browsers
        ADD COLUMN arrivals_seen_at INTEGER NOT NULL DEFAULT 0`;
      yield* sql`UPDATE trusted_browsers
        SET arrivals_seen_at = (SELECT MAX(trusted_at) FROM trusted_browsers)`;
      // Nothing reads `activation` and `access_requests` any more. They stay,
      // so that the version before this one still works if it has to come back.
    }),
    "0008_usage": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      // The last save of each note was the how manieth of which day. See
      // `usage.ts`.
      yield* sql`ALTER TABLE notes ADD COLUMN saved_day INTEGER`;
      yield* sql`ALTER TABLE notes ADD COLUMN day_saves INTEGER`;
    }),
    "0009_departure": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      // A row means that the account is being deleted. See `departure.ts`.
      yield* sql`CREATE TABLE departure (id INTEGER PRIMARY KEY CHECK (id = 1))`;
    }),
    "0010_trash": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      // `active` or `trashed`. See `LifecycleState`.
      yield* sql`ALTER TABLE notes
        ADD COLUMN state TEXT NOT NULL DEFAULT 'active'`;
      yield* sql`ALTER TABLE notes ADD COLUMN erase_at INTEGER
        CHECK ((erase_at IS NOT NULL) = (state = 'trashed'))`;
      yield* sql`CREATE INDEX notes_erase_at ON notes (erase_at)
        WHERE erase_at IS NOT NULL`;
      // The mark that a note leaves when it is erased for good. It holds
      // nothing of the note, and it stays: a browser may come back with an old
      // write after months.
      yield* sql`CREATE TABLE erased_notes (
        id TEXT PRIMARY KEY,
        erased_at INTEGER NOT NULL
      ) WITHOUT ROWID`;
    }),
    "0011_collection_look": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`ALTER TABLE collections
        ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0`;
      // `icon` keeps to what the version before this one can read. See
      // `CollectionSymbol`.
      yield* sql`ALTER TABLE collections ADD COLUMN symbol TEXT`;
    }),
    "0012_labels_and_pins": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`CREATE TABLE labels (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL
      ) WITHOUT ROWID`;
      // The Labels of a note, as a JSON array of their IDs. NULL is none. One
      // that was deleted can still be in it, and means nothing.
      yield* sql`ALTER TABLE notes ADD COLUMN labels TEXT`;
      // The oldest revision that a write may still be based on. See `KeptNote`.
      // NULL is the current one.
      yield* sql`ALTER TABLE notes ADD COLUMN settled INTEGER`;
      // At most one row. `notes` is a JSON array of IDs, in order.
      yield* sql`CREATE TABLE pins (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        notes TEXT NOT NULL,
        revision INTEGER NOT NULL
      )`;
      // `state` can also be `archived` from now on.
    }),
    "0013_receipts": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      // The last changes of each browser. See `receipts.ts`. Nothing is added to
      // `note_writes` any more. What it has from before is still read, because a
      // browser may repeat it, and goes away with its note.
      yield* sql`ALTER TABLE notes ADD COLUMN receipts TEXT`;
      // The random IDs of those changes, as a JSON array. With them, repeating
      // one does not look like new words, which would get a copy of their own.
      yield* sql`ALTER TABLE erased_notes ADD COLUMN operations TEXT`;
      yield* sql`UPDATE erased_notes SET operations =
        (SELECT json_group_array(operation_id) FROM note_writes
          WHERE note_id = erased_notes.id)`;
      yield* sql`DELETE FROM note_writes
        WHERE note_id IN (SELECT id FROM erased_notes)`;
    }),
  }),
});
