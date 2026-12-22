import type {
  LifecycleState,
  NoteStateChange,
  NotesToErase,
  NoteText,
  NoteWrite,
  RefusalReason,
  WriteRefused,
} from "@pingo/domain";
import {
  copyIdOf,
  isBlank,
  isTooLong,
  lifecycleOf,
  NOT_COUNTING,
  Note,
  NoteId,
  NoteReceipt,
  TRASH_MILLIS,
} from "@pingo/domain";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import type { SqlError } from "effect/sql";
import { SqlClient } from "effect/sql";
import type { NoteAccess } from "./access.ts";
import type { KeptNote } from "./hold.ts";
import { Hold, holdAfter } from "./hold.ts";
import type { Usage } from "./usage.ts";
import { makeUsage } from "./usage.ts";

const Row = Schema.Struct({
  ...Note.fields,
  eraseAt: Schema.NullOr(Schema.Number),
  heldFrom: Schema.NullOr(Schema.fromJsonString(Hold.fields.from)),
  heldSince: Schema.NullOr(Hold.fields.since),
  heldUntil: Schema.NullOr(Hold.fields.until),
});
const decodeRows = Schema.decodeUnknownSync(Schema.Array(Row));
const decodeNotes = (rows: unknown): readonly KeptNote[] =>
  decodeRows(rows).map(
    ({ eraseAt, heldFrom, heldSince, heldUntil, ...note }) => ({
      hold:
        heldFrom && heldSince !== null && heldUntil !== null
          ? { from: heldFrom, since: heldSince, until: heldUntil }
          : undefined,
      note: eraseAt === null ? note : { ...note, eraseAt },
    })
  );
const encodeFrom = Schema.encodeSync(Schema.fromJsonString(Hold.fields.from));
const decodeMoments = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ next: Schema.NullOr(Schema.Number) }))
);
const decodeReceipts = Schema.decodeUnknownSync(Schema.Array(NoteReceipt));
const decodeErased = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({ body: Schema.String, id: NoteId, title: Schema.String })
  )
);

const sameText = (a: NoteText, b: NoteText) =>
  a.body === b.body && a.title === b.title;

/** A **Note** that is not as it was. Whoever may see it has to hear of it. */
export interface Change {
  readonly after: KeptNote;
  /** For whoever saw this and does not see `after`. */
  readonly before?: KeptNote | undefined;
}

/** What became of a write. A repetition changes nothing. */
type Outcome =
  | { readonly change?: Change; readonly receipt: NoteReceipt }
  | {
      /** The private copy that keeps the text, if it was made now. */
      readonly change?: Change;
      readonly refusal: RefusalReason;
    };

/** The owner's persisted **Notes**, seen through what a **Session** may access. */
export class Notes extends Context.Service<
  Notes,
  {
    /**
     * Moves a **Note** to **Trash** or back. `undefined` if there is none. A
     * **Restricted Session** gets it as it last could read it.
     */
    readonly changeState: (
      access: NoteAccess,
      id: string,
      change: NoteStateChange
    ) => Effect.Effect<
      { readonly change?: Change; readonly note: Note } | undefined,
      SqlError.SqlError
    >;
    /**
     * Puts everything of a **Collection** in the **Inbox**, whatever its state.
     * It is no write: the revision stays, so an edit that is on its way does
     * not become a conflict.
     */
    readonly detach: (
      collection: string
    ) => Effect.Effect<void, SqlError.SqlError>;
    /**
     * Erases these for good, unless they changed or left **Trash** since.
     * Returns the ones that are gone.
     */
    readonly erase: (
      notes: (typeof NotesToErase.Type)["notes"]
    ) => Effect.Effect<readonly string[], SqlError.SqlError>;
    /** Erases what spent its time in **Trash**. */
    readonly eraseExpired: Effect.Effect<readonly string[], SqlError.SqlError>;
    /**
     * Every **Note** the **Session** may see. All that lists, counts or
     * searches starts here, so nothing else has to filter by permission. Only a
     * personal browser gets the ones in **Trash**.
     */
    readonly list: (
      access: NoteAccess
    ) => Effect.Effect<
      { readonly notes: readonly Note[]; readonly trash?: readonly Note[] },
      SqlError.SqlError
    >;
    /** When the next **Note** leaves **Trash** for good. */
    readonly nextErasure: Effect.Effect<number | undefined, SqlError.SqlError>;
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
    readonly write: (
      access: NoteAccess,
      id: string,
      write: NoteWrite
    ) => Effect.Effect<Outcome, WriteRefused | SqlError.SqlError>;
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
        edited_at AS editedAt, erase_at AS eraseAt,
        holds.from_collections AS heldFrom,
        holds.since AS heldSince, holds.until AS heldUntil
        FROM notes LEFT JOIN holds ON holds.note_id = notes.id`
      );
      const find = (id: string) =>
        Effect.map(
          sql`${keptNotes} WHERE id = ${id}`,
          (rows) => decodeNotes(rows)[0]
        );
      const isErased = (id: string) =>
        Effect.map(
          sql`SELECT 1 FROM erased_notes WHERE id = ${id}`,
          (rows) => rows.length > 0
        );
      const receiptOf = (id: string, operationId: string) =>
        Effect.map(
          sql`SELECT revision, edited_at AS editedAt FROM note_writes
            WHERE note_id = ${id} AND operation_id = ${operationId}`,
          (rows) => decodeReceipts(rows)[0]
        );
      const keepReceipt = (id: string, operationId: string, receipt: Note) =>
        sql`INSERT INTO note_writes
          (note_id, operation_id, revision, edited_at)
          VALUES (${id}, ${operationId}, ${receipt.revision}, ${receipt.editedAt})`;
      /** `used` counts it as a save of the person. A move is none. */
      const save = Effect.fnUntraced(function* (
        { hold, note }: KeptNote,
        used?: Usage
      ) {
        const { body, collection, editedAt, id, revision, title } = note;
        const eraseAt = note.eraseAt ?? null;
        yield* sql`INSERT INTO notes
          (id, revision, title, body, collection_id, edited_at, state, erase_at,
            saved_day, day_saves)
          VALUES (${id}, ${revision}, ${title}, ${body}, ${collection},
            ${editedAt}, ${lifecycleOf(note)}, ${eraseAt},
            ${used?.day ?? null}, ${used?.saves ?? null})
          ON CONFLICT (id) DO UPDATE SET
            collection_id = excluded.collection_id,
            revision = excluded.revision,
            title = excluded.title,
            body = excluded.body,
            edited_at = excluded.edited_at,
            state = excluded.state,
            erase_at = excluded.erase_at,
            saved_day = COALESCE(excluded.saved_day, saved_day),
            day_saves = COALESCE(excluded.day_saves, day_saves)`;
        yield* hold
          ? sql`INSERT OR REPLACE INTO holds
              (note_id, from_collections, since, until)
              VALUES (${id}, ${encodeFrom(hold.from)}, ${hold.since},
                ${hold.until})`
          : sql`DELETE FROM holds WHERE note_id = ${id}`;
        if (used) {
          yield* usage.keep(used);
        }
      });
      /** All of it or nothing, also of what `usage` counted. */
      const settled = <A, E, R>(change: Effect.Effect<A, E, R>) =>
        sql
          .withTransaction(change)
          .pipe(Effect.tapErrorTag("SqlError", () => usage.forget));
      /** The **Inbox** for one that is gone: nobody else sees what is there. */
      const existing = (collection: string | null) =>
        Effect.map(
          sql`SELECT 1 FROM collections WHERE id = ${collection}`,
          (rows) => (rows.length > 0 ? collection : null)
        );
      /** Leaves a mark in the place of each, so that nothing brings it back. */
      const markErased = Effect.fnUntraced(function* (rows: unknown) {
        const now = yield* Clock.currentTimeMillis;
        const erased = decodeErased(rows);
        for (const { id } of erased) {
          yield* sql`INSERT INTO erased_notes (id, erased_at)
            VALUES (${id}, ${now})`;
        }
        yield* usage.release(erased);
        return erased.map(({ id }) => id);
      });
      /**
       * Keeps the text of a write that its **Note** cannot take. See
       * `NoteWrite.keepBoth`. The copy is always private, even if the note is
       * not, and a **Restricted Session** only hears that nothing is lost.
       */
      const keepCopy = Effect.fnUntraced(function* (
        { personal }: NoteAccess,
        { body, keepBoth, operationId, title }: NoteWrite,
        /** What the note says. */
        saved: Note | undefined
      ) {
        if (!keepBoth) {
          return {};
        }
        const text = { body, title };
        if (isBlank(text) || (saved && sameText(saved, text))) {
          return { copy: null };
        }
        const id = copyIdOf(operationId);
        const before = yield* find(id);
        if (before || (yield* isErased(id))) {
          const open = before && lifecycleOf(before.note) === "active";
          return { copy: personal && open ? before.note : null };
        }
        const editedAt = yield* Clock.currentTimeMillis;
        // Without room for it, the browser keeps the text and asks again.
        const used = yield* usage.after(undefined, text, editedAt);
        const note = { ...text, collection: null, editedAt, id, revision: 1 };
        const after = { hold: undefined, note };
        yield* save(after, used);
        return { change: { after }, copy: personal ? note : null };
      });
      /** Writes the next revision. Whoever asks checked that it may. */
      const apply = Effect.fnUntraced(function* (
        { personal }: NoteAccess,
        id: string,
        write: NoteWrite,
        before: KeptNote | undefined,
        collection: string | null
      ) {
        const { body, title } = write;
        const saved = before?.note;
        const now = yield* Clock.currentTimeMillis;
        const used = yield* usage.after(saved, { body, title }, now);
        // A hold gives time to undo showing a private note. One that starts at
        // work was never private.
        const hold =
          before || personal
            ? holdAfter(before, { body, collection, title }, write.hold, now)
            : undefined;
        const receipt = {
          editedAt: saved && sameText(saved, write) ? saved.editedAt : now,
          revision: write.baseRevision + 1,
        };
        const note = { body, collection, id, title, ...receipt };
        const after = { hold, note };
        yield* save(after, used);
        yield* keepReceipt(id, write.operationId, note);
        return { change: { after, before }, receipt };
      });
      /** Whether there is, or can be, such a **Note** for this **Session**. */
      const isHere = Effect.fnUntraced(function* (
        { mayRead }: NoteAccess,
        id: string,
        before: KeptNote | undefined,
        baseRevision: number
      ) {
        return before
          ? mayRead(before)
          : baseRevision === 0 && !(yield* isErased(id));
      });
      const refuse = (
        refusal: RefusalReason,
        { change, ...kept }: Effect.Success<ReturnType<typeof keepCopy>> = {}
      ): Outcome => ({
        ...(change ? { change } : {}),
        refusal: { ...refusal, ...kept } as RefusalReason,
      });

      return {
        changeState: Effect.fn("Notes.changeState")(function* (
          access,
          id,
          { operationId, state }
        ) {
          const before = yield* find(id);
          const allowed =
            before &&
            (access.personal ||
              // Only a personal browser takes a note out of **Trash**.
              (state === "trashed" && access.mayRead(before)));
          if (!allowed) {
            return;
          }
          if (yield* receiptOf(id, operationId)) {
            return { note: before.note };
          }
          if (lifecycleOf(before.note) === state) {
            yield* keepReceipt(id, operationId, before.note);
            return { note: before.note };
          }
          const { eraseAt: _, ...rest } = before.note;
          const now = yield* Clock.currentTimeMillis;
          const note: Note = {
            ...rest,
            // Nobody at work has a way to it, now or once it is back.
            collection: null,
            revision: rest.revision + 1,
            ...(state === "trashed" ? { eraseAt: now + TRASH_MILLIS } : {}),
          };
          const after = { hold: undefined, note };
          yield* save(after);
          yield* keepReceipt(id, operationId, note);
          return {
            change: { after, before },
            // Who has no **Trash** hears nothing of what happens there.
            note: access.personal ? note : before.note,
          };
        }, sql.withTransaction),
        detach: Effect.fn("Notes.detach")(function* (collection) {
          yield* sql`DELETE FROM holds WHERE note_id IN
            (SELECT id FROM notes WHERE collection_id = ${collection})`;
          yield* sql`UPDATE notes SET collection_id = NULL
            WHERE collection_id = ${collection}`;
        }, sql.withTransaction),
        erase: Effect.fn("Notes.erase")(function* (notes) {
          const erased: string[] = [];
          for (const { id, revision } of notes) {
            erased.push(
              ...(yield* markErased(
                yield* sql`DELETE FROM notes WHERE id = ${id}
                  AND revision = ${revision}
                  AND state = ${"trashed" satisfies LifecycleState}
                  RETURNING id, title, body`
              ))
            );
          }
          return erased;
        }, settled),
        eraseExpired: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          return yield* markErased(
            yield* sql`DELETE FROM notes WHERE erase_at <= ${now}
              RETURNING id, title, body`
          );
        }).pipe(settled),
        list: (access) =>
          Effect.map(sql`${keptNotes}`, (rows) => {
            const kept = decodeNotes(rows);
            const notes = kept.filter(access.mayRead).map(({ note }) => note);
            return access.personal
              ? {
                  notes,
                  trash: kept
                    .map(({ note }) => note)
                    .filter((note) => lifecycleOf(note) === "trashed"),
                }
              : { notes };
          }),
        nextErasure: Effect.map(
          sql`SELECT MIN(erase_at) AS next FROM notes WHERE erase_at IS NOT NULL`,
          (rows) => decodeMoments(rows)[0]?.next ?? undefined
        ),
        nextReveal: Effect.map(
          sql`SELECT MIN(until) AS next FROM holds WHERE until < ${NOT_COUNTING}`,
          (rows) => decodeMoments(rows)[0]?.next ?? undefined
        ),
        takeRevealed: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const revealed = decodeNotes(
            yield* sql`${keptNotes} WHERE holds.until <= ${now}`
          );
          yield* sql`DELETE FROM holds WHERE until <= ${now}`;
          return revealed;
        }).pipe(sql.withTransaction),
        write: Effect.fn("Notes.write")(function* (access, id, write) {
          const { baseRevision, collection: wanted } = write;
          const before = yield* find(id);
          const saved = before?.note;
          const collection =
            wanted === undefined
              ? (saved?.collection ?? null)
              : yield* existing(wanted);
          const here = yield* isHere(access, id, before, baseRevision);
          // Before anything else, so that a **Restricted Session** gets this one
          // answer for all that is out of its reach, whatever it wrote.
          if (!(access.personal || (here && access.mayKeepIn(collection)))) {
            return refuse({ _tag: "NotFound" });
          }
          const repeated = yield* receiptOf(id, write.operationId);
          if (repeated) {
            // The note took this text before it went away, and with it.
            return here || !write.keepBoth
              ? { receipt: repeated }
              : refuse({ _tag: "NotFound" }, { copy: null });
          }
          if (isTooLong(write)) {
            return refuse({ _tag: "TooLong" });
          }
          if (!here) {
            return refuse(
              { _tag: "NotFound" },
              yield* keepCopy(access, write, saved)
            );
          }
          if (saved && saved.revision !== baseRevision) {
            return refuse(
              { _tag: "Stale", current: saved },
              yield* keepCopy(access, write, saved)
            );
          }
          return yield* apply(access, id, write, before, collection);
        }, settled),
      };
    })
  );
}
