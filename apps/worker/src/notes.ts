import type {
  LabelGone,
  LabelRename,
  LabelTaken,
  NoteLabelChange,
  NoteStateChange,
  NotesToErase,
  NoteText,
  NoteWrite,
  PinPlace,
  Pins,
  RefusalReason,
  WriteRefused,
} from "@pingo/domain";
import {
  copyIdOf,
  isBlank,
  isTooLong,
  isTrashed,
  LifecycleState,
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
import type { LabelNames, Renamed } from "./labels.ts";
import { makeLabels, namesOf, sortedNames } from "./labels.ts";
import { makePins } from "./pins.ts";
import { Receipts, withReceipt } from "./receipts.ts";
import type { Usage } from "./usage.ts";
import { makeUsage } from "./usage.ts";

const LabelIds = Schema.fromJsonString(Schema.Array(Schema.String));
const encodeLabels = Schema.encodeSync(LabelIds);
const encodeReceipts = Schema.encodeSync(Receipts);

const { archived: _archived, ...told } = Note.fields;
const Row = Schema.Struct({
  ...told,
  eraseAt: Schema.NullOr(Schema.Number),
  heldFrom: Schema.NullOr(Schema.fromJsonString(Hold.fields.from)),
  heldSince: Schema.NullOr(Hold.fields.since),
  heldUntil: Schema.NullOr(Hold.fields.until),
  labels: Schema.NullOr(LabelIds),
  receipts: Schema.optionalKey(Schema.NullOr(Receipts)),
  settled: Schema.NullOr(Schema.Number),
  state: LifecycleState,
});
const decodeRows = Schema.decodeUnknownSync(Schema.Array(Row));
const decodeNotes = (rows: unknown, known: LabelNames): readonly KeptNote[] =>
  decodeRows(rows).map(
    ({
      eraseAt,
      heldFrom,
      heldSince,
      heldUntil,
      labels,
      receipts,
      settled,
      state,
      ...note
    }) => ({
      hold:
        heldFrom && heldSince !== null && heldUntil !== null
          ? { from: heldFrom, since: heldSince, until: heldUntil }
          : undefined,
      labels: labels ?? [],
      note: {
        ...note,
        ...(eraseAt === null ? {} : { eraseAt }),
        ...(state === "archived" ? { archived: true } : {}),
        ...toldLabels(labels ?? [], known),
      },
      receipts: receipts ?? [],
      settled: settled ?? note.revision,
    })
  );
const encodeFrom = Schema.encodeSync(Schema.fromJsonString(Hold.fields.from));
const decodeMoments = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ next: Schema.NullOr(Schema.Number) }))
);
const decodeReceipts = Schema.decodeUnknownSync(Schema.Array(NoteReceipt));
const decodeErased = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      body: Schema.String,
      id: NoteId,
      receipts: Schema.NullOr(Receipts),
      title: Schema.String,
    })
  )
);
const Operations = Schema.fromJsonString(Schema.Array(Schema.String));
const encodeOperations = Schema.encodeSync(Operations);
const decodeMarks = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ operations: Schema.NullOr(Operations) }))
);
const decodeOperations = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ operationId: Schema.String }))
);

/** The **Labels** of a **Note** by their names, if it has any. */
const toldLabels = (
  ids: readonly string[],
  known: LabelNames
): Pick<Note, "labels"> => {
  const labels = namesOf(ids, known);
  return labels.length === 0 ? {} : { labels };
};

/** A **Note** once it is in another state. */
const movedTo = (
  before: KeptNote,
  state: LifecycleState,
  now: number
): KeptNote => {
  const { archived: _, eraseAt, ...rest } = before.note;
  const note: Note = {
    ...rest,
    ...(state === "archived" ? { archived: true } : {}),
    ...(state === "trashed" ? { eraseAt: now + TRASH_MILLIS } : {}),
    revision: rest.revision + 1,
  };
  return state === "trashed" || eraseAt !== undefined
    ? {
        ...before,
        // Nobody at work has a way to it, now or once it is back.
        hold: undefined,
        note: { ...note, collection: null },
        settled: note.revision,
      }
    : { ...before, note };
};

/** Whether a write starts from a text or a place that is not there any more. */
const isLate = ({ note, settled }: KeptNote, baseRevision: number) =>
  baseRevision < settled || baseRevision > note.revision;

const sameText = (a: NoteText, b: NoteText) =>
  a.body === b.body && a.title === b.title;

/** A **Note** that is not as it was. Whoever may see it has to hear of it. */
export interface Change {
  readonly after: KeptNote;
  /** For whoever saw this and does not see `after`. */
  readonly before?: KeptNote | undefined;
}

/** The pinned **Notes** at one moment, for whoever may read them. */
export interface PinnedNotes {
  readonly notes: readonly KeptNote[];
  readonly revision: number;
}

/** What a **Session** may know of them. */
export const pinsSeen = (
  { mayRead, personal }: NoteAccess,
  { notes, revision }: PinnedNotes
): Pins => ({
  notes: notes.filter(mayRead).map(({ note }) => note.id),
  ...(personal ? { revision } : {}),
});

/** What happened to the **Labels**, for whoever may hear of it. */
export interface LabelChange {
  readonly all: readonly string[];
  /** The **Notes** that have it, or had it. Whoever sees one is told. */
  readonly on: readonly KeptNote[];
  readonly removed?: string;
  readonly renamed?: LabelRename;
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
     * Moves a **Note** to the archive or **Trash**, or back. `undefined` if
     * there is none for this **Session**. A **Restricted Session** gets one that
     * went to **Trash** as it last could read it.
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
     * Changes the **Labels** of a **Note**. `undefined` if there is none for
     * this **Session**. `news` are changes of the **Labels** themselves.
     */
    readonly changeLabels: (
      access: NoteAccess,
      id: string,
      change: NoteLabelChange
    ) => Effect.Effect<
      | {
          readonly change?: Change;
          readonly news: readonly LabelChange[];
          readonly note: Note;
        }
      | undefined,
      SqlError.SqlError | WriteRefused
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
     * Every **Note** the **Session** may see, and what is known of all of them.
     * All that lists, counts or searches starts here, so nothing else has to
     * filter by permission. Only a personal browser gets the ones in **Trash**
     * and the list of **Labels**.
     */
    readonly list: (access: NoteAccess) => Effect.Effect<
      {
        readonly archive: readonly Note[];
        readonly labels?: readonly string[];
        readonly notes: readonly Note[];
        readonly pins: Pins;
        readonly trash?: readonly Note[];
      },
      SqlError.SqlError
    >;
    /** When the next **Note** leaves **Trash** for good. */
    readonly nextErasure: Effect.Effect<number | undefined, SqlError.SqlError>;
    /** When the next hold ends, or did without `takeRevealed` since. */
    readonly nextReveal: Effect.Effect<number | undefined, SqlError.SqlError>;
    /**
     * Pins a **Note** or moves its pin. `undefined` if there is no active one.
     * Only for a personal browser, and so are all of these.
     */
    readonly pin: (
      id: string,
      place: PinPlace
    ) => Effect.Effect<PinnedNotes | undefined, SqlError.SqlError>;
    readonly pinned: Effect.Effect<PinnedNotes, SqlError.SqlError>;
    /** Its **Notes** stay. `undefined` if there is no such **Label**. */
    readonly removeLabel: (
      name: string
    ) => Effect.Effect<LabelChange | undefined, SqlError.SqlError>;
    /** `undefined` if it has that name already. */
    readonly renameLabel: (
      rename: LabelRename
    ) => Effect.Effect<
      LabelChange | undefined,
      LabelGone | LabelTaken | SqlError.SqlError
    >;
    /**
     * The **Notes** whose hold ended, each only once. Whoever may see them has
     * to hear of them now.
     */
    readonly takeRevealed: Effect.Effect<
      readonly KeptNote[],
      SqlError.SqlError
    >;
    readonly unpin: (
      id: string
    ) => Effect.Effect<PinnedNotes, SqlError.SqlError>;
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
      const labels = makeLabels(sql);
      const pins = makePins(sql);
      const usage = makeUsage(sql);
      const columns = `id, revision, title, body, collection_id AS collection,
        edited_at AS editedAt, erase_at AS eraseAt, state, labels, settled,
        holds.from_collections AS heldFrom,
        holds.since AS heldSince, holds.until AS heldUntil`;
      const source = "FROM notes LEFT JOIN holds ON holds.note_id = notes.id";
      /** Every **Note** with its hold. A `WHERE` may follow. */
      const keptNotes = sql.literal(`SELECT ${columns} ${source}`);
      /** One of them with its receipts, to change it. */
      const find = Effect.fnUntraced(function* (id: string) {
        return decodeNotes(
          yield* sql`${sql.literal(`SELECT ${columns}, receipts ${source}`)}
            WHERE id = ${id}`,
          yield* labels.all
        )[0];
      });
      /** The ones that have a **Label**. */
      const labelled = Effect.fnUntraced(function* (id: string) {
        const rows = yield* sql`${keptNotes} WHERE labels IS NOT NULL`;
        return decodeNotes(rows, yield* labels.all).filter((kept) =>
          kept.labels.includes(id)
        );
      });
      const pinnedNow = Effect.gen(function* () {
        const { notes: ids, revision } = yield* pins.read;
        const known = yield* labels.all;
        // As one value: a query takes a hundred, and there can be more pins.
        const rows =
          ids.length === 0
            ? []
            : yield* sql`${keptNotes} WHERE id IN
                (SELECT value FROM json_each(${JSON.stringify(ids)}))`;
        const notes = new Map(
          decodeNotes(rows, known).map((kept) => [kept.note.id, kept])
        );
        return { notes: ids.flatMap((id) => notes.get(id) ?? []), revision };
      });
      /** The news of a **Label**. `on` are the **Notes** that had it. */
      const newsOf = Effect.fnUntraced(function* (
        on: readonly KeptNote[],
        what: Pick<LabelChange, "removed" | "renamed">
      ) {
        return { all: sortedNames((yield* labels.all).values()), on, ...what };
      });
      const newName = Effect.fnUntraced(function* ({ from, id, to }: Renamed) {
        return yield* newsOf(yield* labelled(id), { renamed: { from, to } });
      });
      /** The changes that an erased **Note** took. `undefined` if it is not. */
      const erasedAfter = (id: string) =>
        Effect.map(
          sql`SELECT operations FROM erased_notes WHERE id = ${id}`,
          (rows) => {
            const [mark] = decodeMarks(rows);
            return mark && (mark.operations ?? []);
          }
        );
      const isErased = (id: string) =>
        Effect.map(erasedAfter(id), (operations) => operations !== undefined);
      /** The answer to a change that this **Note** took already. */
      const receiptOf = Effect.fnUntraced(function* (
        { note, receipts = [] }: KeptNote,
        operationId: string
      ) {
        const known = receipts.find((each) => each.operationId === operationId);
        if (known) {
          return { editedAt: known.editedAt, revision: known.revision };
        }
        // From before the notes kept their own.
        const rows =
          yield* sql`SELECT revision, edited_at AS editedAt FROM note_writes
            WHERE note_id = ${note.id} AND operation_id = ${operationId}`;
        return decodeReceipts(rows)[0];
      });
      /** It took this change. For who saves it next. */
      const took = (
        kept: KeptNote,
        { session }: NoteAccess,
        operationId: string
      ): KeptNote => {
        const { editedAt, revision } = kept.note;
        const receipt = { editedAt, operationId, revision, session };
        return {
          ...kept,
          receipts: withReceipt(kept.receipts ?? [], receipt),
        };
      };
      /** `used` counts it as a save of the person. A move is none. */
      const save = Effect.fnUntraced(function* (
        { hold, labels: ids, note, receipts, settled: since }: KeptNote,
        used?: Usage
      ) {
        const { body, collection, editedAt, id, revision, title } = note;
        const eraseAt = note.eraseAt ?? null;
        yield* sql`INSERT INTO notes
          (id, revision, title, body, collection_id, edited_at, state, erase_at,
            labels, settled, receipts, saved_day, day_saves)
          VALUES (${id}, ${revision}, ${title}, ${body}, ${collection},
            ${editedAt}, ${lifecycleOf(note)}, ${eraseAt},
            ${ids.length === 0 ? null : encodeLabels(ids)},
            ${since === revision ? null : since},
            ${receipts?.length ? encodeReceipts(receipts) : null}, ${used?.day ?? null}, ${used?.saves ?? null})
          ON CONFLICT (id) DO UPDATE SET
            collection_id = excluded.collection_id,
            revision = excluded.revision,
            title = excluded.title,
            body = excluded.body,
            edited_at = excluded.edited_at,
            state = excluded.state,
            erase_at = excluded.erase_at,
            labels = excluded.labels,
            settled = excluded.settled,
            receipts = excluded.receipts,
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
        for (const { id, receipts } of erased) {
          const older = decodeOperations(
            yield* sql`DELETE FROM note_writes WHERE note_id = ${id}
              RETURNING operation_id AS operationId`
          );
          const operations = [...older, ...(receipts ?? [])].map(
            ({ operationId }) => operationId
          );
          yield* sql`INSERT INTO erased_notes (id, erased_at, operations)
            VALUES (${id}, ${now}, ${encodeOperations(operations)})`;
        }
        yield* usage.release(erased);
        return erased.map(({ id }) => id);
      });
      /**
       * Keeps the text of a write that its **Note** cannot take. See
       * `NoteWrite.keepBoth`. The copy is always private, even if the note is
       * not, and a **Restricted Session** only hears that nothing is lost. It
       * has the **Labels** of the note, to be found like it.
       */
      const keepCopy = Effect.fnUntraced(function* (
        { personal }: NoteAccess,
        { body, keepBoth, operationId, title }: NoteWrite,
        /** The note, if there still is one. */
        kept: KeptNote | undefined
      ) {
        if (!keepBoth) {
          return {};
        }
        const text = { body, title };
        const saved = kept?.note;
        if (isBlank(text) || (saved && sameText(saved, text))) {
          return { copy: null };
        }
        const id = copyIdOf(operationId);
        const before = yield* find(id);
        if (before || (yield* isErased(id))) {
          const open = before && !isTrashed(before.note);
          return { copy: personal && open ? before.note : null };
        }
        const editedAt = yield* Clock.currentTimeMillis;
        // Without room for it, the browser keeps the text and asks again.
        const used = yield* usage.after(undefined, text, editedAt);
        const ids = kept?.labels ?? [];
        const note = {
          ...text,
          ...(saved?.labels ? { labels: saved.labels } : {}),
          collection: null,
          editedAt,
          id,
          revision: 1,
        };
        const after = { hold: undefined, labels: ids, note, settled: 1 };
        yield* save(after, used);
        return { change: { after }, copy: personal ? note : null };
      });
      /** Writes the next revision. Whoever asks checked that it may. */
      const apply = Effect.fnUntraced(function* (
        access: NoteAccess,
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
          before || access.personal
            ? holdAfter(before, { body, collection, title }, write.hold, now)
            : undefined;
        const receipt = {
          editedAt: saved && sameText(saved, write) ? saved.editedAt : now,
          revision: (saved?.revision ?? 0) + 1,
        };
        // An edit changes neither its Labels nor whether it is archived.
        const note = { ...saved, body, collection, id, title, ...receipt };
        const written = {
          ...before,
          hold,
          labels: before?.labels ?? [],
          note,
          settled: note.revision,
        };
        const after = took(written, access, write.operationId);
        yield* save(after, used);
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
      /** What a write that came before was told, if this one repeats it. */
      const answered = Effect.fnUntraced(function* (
        id: string,
        { keepBoth, operationId }: NoteWrite,
        before: KeptNote | undefined,
        here: boolean
      ): Effect.fn.Return<Outcome | undefined, SqlError.SqlError> {
        const receipt = before && (yield* receiptOf(before, operationId));
        if (receipt && (here || !keepBoth)) {
          return { receipt };
        }
        const erased = before ? undefined : yield* erasedAfter(id);
        // The note took this text before it went away, and with it.
        return receipt || erased?.includes(operationId)
          ? refuse({ _tag: "NotFound" }, keepBoth ? { copy: null } : {})
          : undefined;
      });

      return {
        changeState: Effect.fn("Notes.changeState")(function* (
          access,
          id,
          { operationId, state }
        ) {
          const before = yield* find(id);
          if (!before) {
            return;
          }
          const repeated = yield* receiptOf(before, operationId);
          const allowed = repeated
            ? access.personal || access.mayRead(before)
            : access.mayMoveTo(before, state);
          if (!allowed) {
            return;
          }
          if (repeated) {
            return { note: before.note };
          }
          if (lifecycleOf(before.note) === state) {
            yield* save(took(before, access, operationId));
            return { note: before.note };
          }
          const now = yield* Clock.currentTimeMillis;
          const after = took(movedTo(before, state, now), access, operationId);
          yield* save(after);
          yield* pins.remove(id);
          return {
            change: { after, before },
            // Who has no **Trash** hears nothing of what happens there.
            note:
              access.personal || state !== "trashed" ? after.note : before.note,
          };
        }, sql.withTransaction),
        changeLabels: Effect.fn("Notes.changeLabels")(function* (
          access,
          id,
          { operationId, ...what }
        ) {
          const before = yield* find(id);
          if (!(before && access.mayLabel(before))) {
            return;
          }
          if (yield* receiptOf(before, operationId)) {
            return { news: [], note: before.note };
          }
          const seen = access.personal
            ? undefined
            : new Set(
                decodeNotes(
                  yield* sql`${keptNotes} WHERE labels IS NOT NULL`,
                  new Map()
                )
                  .filter(access.mayRead)
                  .flatMap((kept) => kept.labels)
              );
          const count = (yield* labels.all).size;
          const { ids, known, renamed } = yield* labels.change(
            before.labels,
            what,
            (label) => seen === undefined || seen.has(label)
          );
          const news: LabelChange[] = [];
          for (const each of renamed) {
            // The note itself says it to whoever sees this one.
            const { on, ...rest } = yield* newName(each);
            news.push({
              ...rest,
              on: on.filter((kept) => kept.note.id !== id),
            });
          }
          if (known.size > count) {
            news.push(yield* newsOf([], {}));
          }
          const had = before.labels.filter((label) => known.has(label));
          if (
            ids.length === had.length &&
            ids.every((label) => had.includes(label))
          ) {
            return { news, note: before.note };
          }
          const { labels: _, ...rest } = before.note;
          const note = {
            ...rest,
            ...toldLabels(ids, known),
            revision: rest.revision + 1,
          };
          const changed = { ...before, labels: ids, note };
          const after = took(changed, access, operationId);
          yield* save(after);
          return { change: { after, before }, news, note };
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
                  RETURNING id, title, body, receipts`
              ))
            );
          }
          return erased;
        }, settled),
        eraseExpired: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          return yield* markErased(
            yield* sql`DELETE FROM notes WHERE erase_at <= ${now}
              RETURNING id, title, body, receipts`
          );
        }).pipe(settled),
        list: (access) =>
          Effect.gen(function* () {
            const known = yield* labels.all;
            const kept = decodeNotes(yield* sql`${keptNotes}`, known);
            const seen = kept.filter(access.mayRead).map(({ note }) => note);
            const list = {
              archive: seen.filter(({ archived }) => archived),
              notes: seen.filter(({ archived }) => !archived),
              pins: pinsSeen(access, yield* pinnedNow),
            };
            return access.personal
              ? {
                  ...list,
                  labels: sortedNames(known.values()),
                  trash: kept.map(({ note }) => note).filter(isTrashed),
                }
              : list;
          }),
        nextErasure: Effect.map(
          sql`SELECT MIN(erase_at) AS next FROM notes WHERE erase_at IS NOT NULL`,
          (rows) => decodeMoments(rows)[0]?.next ?? undefined
        ),
        nextReveal: Effect.map(
          sql`SELECT MIN(until) AS next FROM holds WHERE until < ${NOT_COUNTING}`,
          (rows) => decodeMoments(rows)[0]?.next ?? undefined
        ),
        pin: Effect.fn("Notes.pin")(function* (id, place) {
          const kept = yield* find(id);
          if (!kept || lifecycleOf(kept.note) !== "active") {
            return;
          }
          yield* pins.place(id, place);
          return yield* pinnedNow;
        }, sql.withTransaction),
        pinned: pinnedNow,
        removeLabel: Effect.fn("Notes.removeLabel")(function* (name) {
          const known = yield* labels.all;
          const label = yield* labels.remove(name);
          if (!label) {
            return;
          }
          const rows = yield* sql`${keptNotes} WHERE labels IS NOT NULL`;
          const on = decodeNotes(rows, known).filter((kept) =>
            kept.labels.includes(label.id)
          );
          return yield* newsOf(on, { removed: label.name });
        }, sql.withTransaction),
        renameLabel: Effect.fn("Notes.renameLabel")(function* (rename) {
          const renamed = yield* labels.rename(rename);
          return renamed && (yield* newName(renamed));
        }, sql.withTransaction),
        unpin: Effect.fn("Notes.unpin")(function* (id) {
          yield* pins.remove(id);
          return yield* pinnedNow;
        }, sql.withTransaction),
        takeRevealed: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const revealed = decodeNotes(
            yield* sql`${keptNotes} WHERE holds.until <= ${now}`,
            yield* labels.all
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
          const repeated = yield* answered(id, write, before, here);
          if (repeated) {
            return repeated;
          }
          if (isTooLong(write)) {
            return refuse({ _tag: "TooLong" });
          }
          if (!here) {
            return refuse(
              { _tag: "NotFound" },
              yield* keepCopy(access, write, before)
            );
          }
          if (saved && isLate(before, baseRevision)) {
            return refuse(
              { _tag: "Stale", current: saved },
              yield* keepCopy(access, write, before)
            );
          }
          return yield* apply(access, id, write, before, collection);
        }, settled),
      };
    })
  );
}
