import type { NoteWrite, RefusalReason } from "@pingo/domain";
import { isTooLong, Note, NoteReceipt, WriteRefused } from "@pingo/domain";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import type { SqlError } from "effect/sql";
import { SqlClient } from "effect/sql";
import type { NoteAccess } from "./access.ts";

const decodeNotes = Schema.decodeUnknownSync(Schema.Array(Note));
const decodeReceipts = Schema.decodeUnknownSync(Schema.Array(NoteReceipt));

const refuse = (reason: RefusalReason) =>
  Effect.fail(new WriteRefused({ reason }));

/** The owner's persisted **Notes**, seen through what a **Session** may access. */
export class Notes extends Context.Service<
  Notes,
  {
    readonly list: (
      access: NoteAccess
    ) => Effect.Effect<readonly Note[], SqlError.SqlError>;
    /** `written` is absent when the write is a repetition: nothing changed. */
    readonly write: (
      access: NoteAccess,
      id: string,
      write: NoteWrite
    ) => Effect.Effect<
      { readonly receipt: NoteReceipt; readonly written?: Note },
      WriteRefused | SqlError.SqlError
    >;
  }
>()("pingo/Notes") {
  static readonly layer = Layer.effect(
    Notes,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const columns = sql.literal(
        "id, revision, title, body, edited_at AS editedAt"
      );
      return {
        list: (access) =>
          Effect.map(sql`SELECT ${columns} FROM notes`, (rows) =>
            decodeNotes(rows).filter(access.mayRead)
          ),
        write: Effect.fn("Notes.write")(function* (
          access,
          id,
          { baseRevision, body, operationId, title }
        ) {
          const [saved] = decodeNotes(
            yield* sql`SELECT ${columns} FROM notes WHERE id = ${id}`
          );
          const allowed = saved
            ? access.mayRead(saved) && access.mayWrite(saved)
            : baseRevision === 0 && access.mayWrite(saved);
          if (!allowed) {
            return yield* refuse({ _tag: "NotFound" });
          }
          const [repeated] = decodeReceipts(
            yield* sql`SELECT revision, edited_at AS editedAt FROM note_writes
              WHERE note_id = ${id} AND operation_id = ${operationId}`
          );
          if (repeated) {
            return { receipt: repeated };
          }
          if (isTooLong({ body, title })) {
            return yield* refuse({ _tag: "TooLong" });
          }
          if (saved && saved.revision !== baseRevision) {
            return yield* refuse({ _tag: "Stale", current: saved });
          }
          const receipt = {
            editedAt: yield* Clock.currentTimeMillis,
            revision: baseRevision + 1,
          };
          const written = { body, id, title, ...receipt };
          yield* sql`INSERT INTO notes (id, revision, title, body, edited_at)
            VALUES (${id}, ${receipt.revision}, ${title}, ${body}, ${receipt.editedAt})
            ON CONFLICT (id) DO UPDATE SET
              revision = excluded.revision,
              title = excluded.title,
              body = excluded.body,
              edited_at = excluded.edited_at`;
          yield* sql`INSERT INTO note_writes
            (note_id, operation_id, revision, edited_at)
            VALUES (${id}, ${operationId}, ${receipt.revision}, ${receipt.editedAt})`;
          return { receipt, written };
        }, sql.withTransaction),
      };
    })
  );
}
