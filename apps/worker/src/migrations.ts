import { SqliteMigrator } from "@effect/sql-sqlite-do";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";

/**
 * The schema of each owner's database. An object applies what it is missing
 * when it wakes, so never edit an entry that was deployed: add the next number.
 */
export const migrations = SqliteMigrator.layer({
  loader: SqliteMigrator.fromRecord({
    "0001_pings": Effect.flatMap(
      SqlClient.SqlClient,
      (sql) => sql`CREATE TABLE pings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        count INTEGER NOT NULL
      )`
    ),
  }),
});
