import type { NoteWrite, RefusalReason } from "@pingo/domain";
import {
  isTooLong,
  NOT_COUNTING,
  Note,
  NoteReceipt,
  WriteRefused,
} from "@pingo/domain";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import type { SqlError } from "effect/sql";
import { SqlClient } from "effect/sql";
import type { NoteAccess } from "./access.ts";
import type { KeptNote } from "./hold.ts";
import { Hold, holdAfter } from "./hold.ts";
import { makeUsage } from "./usage.ts";

const Row = Schema.Struct({
  ...Note.fields,
  heldFrom: Schema.NullOr(Schema.fromJsonString(Hold.fields.from)),
  heldSince: Schema.NullOr(Hold.fields.since),
  heldUntil: Schema.NullOr(Hold.fields.until),
});
const decodeRows = Schema.decodeUnknownSync(Schema.Array(Row));
const decodeNotes = (rows: unknown): readonly KeptNote[] =>
  decodeRows(rows).map(({ heldFrom, heldSince, heldUntil, ...note }) => ({
    hold:
      heldFrom && heldSince !== null && heldUntil !== null
        ? { from: heldFrom, since: heldSince, until: heldUntil }
        : undefined,
    note,
  }));
const encodeFrom = Schema.encodeSync(Schema.fromJsonString(Hold.fields.from));
const decodeEnds = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ until: Schema.NullOr(Schema.Number) }))
);
const decodeReceipts = Schema.decodeUnknownSync(Schema.Array(NoteReceipt));

const refuse = (reason: RefusalReason) =>
  Effect.fail(new WriteRefused({ reason }));

/** The owner's persisted **Notes**, seen through what a **Session** may access. */
export class Notes extends Context.Service<
  Notes,
  {
    /**
     * Every **Note** the **Session** may see. All that lists, counts or
     * searches starts here, so nothing else has to filter by permission.
     */
    readonly list: (
      access: NoteAccess
    ) => Effect.Effect<readonly Note[], SqlError.SqlError>;
    /** When the next hold ends, or did without `takeRevealed` since. */
    readonly nextReveal: Effect.Effect<number | undefined, SqlError.SqlError>;
    /**
     * The **Notes** whose hold ended, each only once. Whoever may see them has
     * to hear of them now.
     */
    readonly takeRevealed: Effect.Effect<
      readonly KeptNote[],
      SqlError.SqlError
    >;
    /**
     * `written` is absent when the write is a repetition: nothing changed.
     * `before` is what it replaced, for whoever saw that and not this.
     */
    readonly write: (
      access: NoteAccess,
      id: string,
      write: NoteWrite
    ) => Effect.Effect<
      {
        readonly before?: KeptNote | undefined;
        readonly receipt: NoteReceipt;
        readonly written?: KeptNote;
      },
      WriteRefused | SqlError.SqlError
    >;
  }
>()("pingo/Notes") {
  static readonly layer = Layer.effect(
    Notes,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const usage = makeUsage(sql);
      /** Every **Note** with its hold. A `WHERE` may follow. */
      const keptNotes = sql.literal(
        `SELECT id, revision, title, body, collection_id AS collection,
        edited_at AS editedAt, holds.from_collections AS heldFrom,
        holds.since AS heldSince, holds.until AS heldUntil
        FROM notes LEFT JOIN holds ON holds.note_id = notes.id`
      );
      const keepHold = (id: string, hold: Hold | undefined) =>
        hold
          ? sql`INSERT OR REPLACE INTO holds
              (note_id, from_collections, since, until)
              VALUES (${id}, ${encodeFrom(hold.from)}, ${hold.since},
                ${hold.until})`
          : sql`DELETE FROM holds WHERE note_id = ${id}`;
      /** The **Inbox** for one that is gone: nobody else sees what is there. */
      const existing = (collection: string | null) =>
        Effect.map(
          sql`SELECT 1 FROM collections WHERE id = ${collection}`,
          (rows) => (rows.length > 0 ? collection : null)
        );
      return {
        list: (access) =>
          Effect.map(sql`${keptNotes}`, (rows) =>
            decodeNotes(rows)
              .filter(access.mayRead)
              .map(({ note }) => note)
          ),
        nextReveal: Effect.map(
          sql`SELECT MIN(until) AS until FROM holds WHERE until < ${NOT_COUNTING}`,
          (rows) => decodeEnds(rows)[0]?.until ?? undefined
        ),
        takeRevealed: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const revealed = decodeNotes(
            yield* sql`${keptNotes} WHERE holds.until <= ${now}`
          );
          yield* sql`DELETE FROM holds WHERE until <= ${now}`;
          return revealed;
        }).pipe(sql.withTransaction),
        write: Effect.fn("Notes.write")(
          function* (
            access,
            id,
            {
              baseRevision,
              body,
              collection: wanted,
              hold: asked,
              operationId,
              title,
            }
          ) {
            const [before] = decodeNotes(
              yield* sql`${keptNotes} WHERE id = ${id}`
            );
            const saved = before?.note;
            const allowed = before
              ? access.mayRead(before) && access.mayWrite(before)
              : baseRevision === 0 && access.mayWrite(before);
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
            const collection =
              wanted === undefined
                ? (saved?.collection ?? null)
                : yield* existing(wanted);
            const now = yield* Clock.currentTimeMillis;
            const used = yield* usage.after(saved, { body, title }, now);
            const hold = holdAfter(
              before,
              { body, collection, title },
              asked,
              now
            );
            const sameText = saved?.body === body && saved.title === title;
            const receipt = {
              editedAt: sameText ? saved.editedAt : now,
              revision: baseRevision + 1,
            };
            const note = { body, collection, id, title, ...receipt };
            yield* sql`INSERT INTO notes
            (id, revision, title, body, collection_id, edited_at, saved_day,
              day_saves)
            VALUES (${id}, ${receipt.revision}, ${title}, ${body}, ${collection},
              ${receipt.editedAt}, ${used.day}, ${used.saves})
            ON CONFLICT (id) DO UPDATE SET
              collection_id = excluded.collection_id,
              revision = excluded.revision,
              title = excluded.title,
              body = excluded.body,
              edited_at = excluded.edited_at,
              saved_day = excluded.saved_day,
              day_saves = excluded.day_saves`;
            yield* keepHold(id, hold);
            yield* sql`INSERT INTO note_writes
            (note_id, operation_id, revision, edited_at)
            VALUES (${id}, ${operationId}, ${receipt.revision}, ${receipt.editedAt})`;
            yield* usage.keep(used);
            return { before, receipt, written: { hold, note } };
          },
          sql.withTransaction,
          Effect.tapErrorTag("SqlError", () => usage.forget)
        ),
      };
    })
  );
}
