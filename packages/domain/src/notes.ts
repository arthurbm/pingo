import { Schema } from "effect";
import { CollectionId } from "./collections.ts";
import { LabelName } from "./labels.ts";

/** Chosen by the browser that first writes the **Note**. */
export const NoteId = Schema.String.check(Schema.isUUID());

/** How many writes a **Note** has had. Zero means it was never saved. */
export const Revision = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

/** What a person writes. Kept exactly as entered. */
const noteText = { body: Schema.String, title: Schema.String };
export interface NoteText {
  readonly body: string;
  readonly title: string;
}

export const MAX_BODY_BYTES = 500_000;
export const MAX_TITLE_CHARACTERS = 200;
const encoder = new TextEncoder();

/** What a body takes of its limit. */
export const bytesOf = (body: string): number => encoder.encode(body).length;

/** Whether the text is over a limit. It is then refused whole, never cut. */
export const isTooLong = ({ body, title }: NoteText): boolean =>
  title.length > MAX_TITLE_CHARACTERS ||
  // No UTF-16 unit takes more than three bytes, so most text needs no encoding.
  (body.length * 3 > MAX_BODY_BYTES && bytesOf(body) > MAX_BODY_BYTES);

/** Whether there is nothing worth creating a **Note** for. */
export const isBlank = ({ body, title }: NoteText): boolean =>
  title.trim() === "" && body.trim() === "";

/** A saved **Note**. */
export const Note = Schema.Struct({
  ...noteText,
  /**
   * It is in the archive. Whoever sees it active sees it there too. It travels
   * in fields that apps from before the archive do not read.
   */
  archived: Schema.optionalKey(Schema.Literal(true)),
  /** Where it is kept. `null` is the private **Inbox**. */
  collection: Schema.NullOr(CollectionId),
  /** When its text was last changed, in milliseconds since 1970. */
  editedAt: Schema.Number,
  /**
   * When it is erased for good. Only a **Note** in **Trash** has it, and that
   * is what tells it apart. Only a personal browser ever receives one, in a
   * field that apps from before **Trash** do not read.
   */
  eraseAt: Schema.optionalKey(Schema.Number),
  id: NoteId,
  /** Absent without any. They never change who sees it. */
  labels: Schema.optionalKey(Schema.Array(LabelName)),
  revision: Revision,
});
export type Note = typeof Note.Type;

/** How long **Trash** keeps a **Note**. */
export const TRASH_MILLIS = 30 * 24 * 60 * 60 * 1000;

/** Where a **Note** can be, whatever its **Collection**. */
export const LifecycleState = Schema.Literals([
  "active",
  "archived",
  "trashed",
]);
export type LifecycleState = typeof LifecycleState.Type;
export const lifecycleOf = ({
  archived,
  eraseAt,
}: Pick<Note, "archived" | "eraseAt">): LifecycleState => {
  if (eraseAt !== undefined) {
    return "trashed";
  }
  return archived ? "archived" : "active";
};
export const isTrashed = (note: Pick<Note, "eraseAt">): boolean =>
  note.eraseAt !== undefined;

/**
 * Moves a **Note** to the archive or **Trash**, or back. What leaves **Trash**
 * goes to the **Inbox**. What leaves the archive never left its place. A retry
 * repeats it unchanged, so that a late one undoes nothing that came after.
 */
export const NoteStateChange = Schema.Struct({
  operationId: Schema.String.check(Schema.isUUID()),
  state: LifecycleState,
});
export type NoteStateChange = typeof NoteStateChange.Type;

/**
 * **Notes** in **Trash** as the person saw them. One that changed or left since
 * is not erased.
 */
export const NotesToErase = Schema.Struct({
  notes: Schema.Array(Schema.Struct({ id: NoteId, revision: Revision })),
});

/**
 * The ID of the private copy that keeps the text of an operation. The same
 * operation always gives the same one, which is what makes the copy single. An
 * operation has a random (version 4) UUID, so no other note has this ID.
 */
export const copyIdOf = (operationId: string): string =>
  `${operationId.slice(0, 14)}8${operationId.slice(15)}`;

/**
 * How long a **Note** that enters a **Collection** stays hidden from every
 * **Restricted Session** that could not already see it. The person can still
 * undo. The server never waits longer, whatever a browser asks.
 */
export const HOLD_MILLIS = 5000;

/**
 * The end of a hold that did not start counting, because the **Note** is still
 * empty. The first word starts it, so nobody loses the time to undo by thinking.
 */
export const NOT_COUNTING = Number.MAX_SAFE_INTEGER;

/**
 * One automatic save. A retry repeats it unchanged, `operationId` included, and
 * the server applies it once. Later typing is a new operation.
 */
export const NoteWrite = Schema.Struct({
  ...noteText,
  /** The revision this text was based on. Zero creates the **Note**. */
  baseRevision: Revision,
  /**
   * Where the **Note** goes, with `null` for the **Inbox**. Without it, a new
   * one goes to the **Inbox** and an existing one stays where it is: writes
   * from before **Collections** existed say nothing about it.
   */
  collection: Schema.optionalKey(Schema.NullOr(CollectionId)),
  /**
   * What is left of `HOLD_MILLIS` for the person who chose this **Collection**,
   * in milliseconds. A change that waited longer than that without a connection
   * says zero. Without it, the whole time applies. It only means something in a
   * write that moves the **Note**, or brings the first words after that.
   */
  hold: Schema.optionalKey(Schema.Number),
  /**
   * The person changed this text, so if the **Note** cannot take it, it becomes
   * a private copy. Without it, nothing is written: the browser only wanted to
   * move the note, or it is an app from before copies, which keeps the text.
   */
  keepBoth: Schema.optionalKey(Schema.Boolean),
  operationId: Schema.String.check(Schema.isUUID()),
});
export type NoteWrite = typeof NoteWrite.Type;

/**
 * Where a pinned **Note** goes in the one order there is: right after another,
 * or first of all with `null`. `before` is what came next on the screen, for
 * when `after` is not pinned any more.
 */
export const PinPlace = Schema.Struct({
  after: Schema.NullOr(NoteId),
  before: Schema.NullOr(NoteId),
});
export type PinPlace = typeof PinPlace.Type;

/** The order after `id` went to its place. Browsers show it before the answer. */
export const placePin = (
  order: readonly string[],
  id: string,
  { after, before }: PinPlace
): readonly string[] => {
  const others = order.filter((other) => other !== id);
  if (after === null) {
    return [id, ...others];
  }
  const above = others.indexOf(after);
  const below = before === null ? -1 : others.indexOf(before);
  const next = below < 0 ? others.length : below;
  return [
    ...others.slice(0, above < 0 ? next : above + 1),
    id,
    ...others.slice(above < 0 ? next : above + 1),
  ];
};

/** The pinned **Notes** that a **Session** may see, in order. */
export const Pins = Schema.Struct({
  notes: Schema.Array(NoteId),
  /**
   * Grows with each change, so an answer and an event can come in any order.
   * Only a personal browser is told: it counts changes others may not know of.
   */
  revision: Schema.optionalKey(Schema.Number),
});
export type Pins = typeof Pins.Type;

/** What a write produced. Repeating the write returns the same receipt. */
export const NoteReceipt = Schema.Struct({
  editedAt: Schema.Number,
  revision: Revision,
});
export type NoteReceipt = typeof NoteReceipt.Type;

/**
 * Where the text of a refused write is now. `null` says that nothing is lost and
 * there is nothing to open: the text was there already, it was blank, its copy
 * is in **Trash**, or the **Session** may not know of the copy. Without it, only
 * the browser has the text.
 */
const copy = Schema.optionalKey(Schema.NullOr(Note));

/** Why a write was not applied. */
export const RefusalReason = Schema.TaggedUnion({
  /**
   * The owner has as many **Notes** or as much text as one may have. A shorter
   * text goes through, and so does this one once there is room.
   */
  Full: {},
  /** The **Note**, or the owner, has as many **Labels** as one may have. */
  LabelsFull: {},
  /**
   * There is no such **Note**, it is in **Trash**, or this **Session** may not
   * see it. A **Restricted Session** is never told which.
   */
  NotFound: { copy },
  /** The owner saved too often today. It goes through later. */
  Paused: {},
  /** The **Note** changed since `baseRevision`. */
  Stale: { copy, current: Note },
  /** The text is over a limit. See `isTooLong`. */
  TooLong: {},
});
export type RefusalReason = typeof RefusalReason.Type;

/** The write changed nothing. Repeating it only helps with `Full` and `Paused`. */
export class WriteRefused extends Schema.TaggedError<WriteRefused>()(
  "WriteRefused",
  { reason: RefusalReason },
  { httpApiStatus: 409 }
) {}
