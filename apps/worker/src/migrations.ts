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
  }),
});
