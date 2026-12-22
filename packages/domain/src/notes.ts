import { Schema } from "effect";
import { CollectionId } from "./collections.ts";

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

const MAX_BODY_BYTES = 500_000;
const MAX_TITLE_CHARACTERS = 200;
const encoder = new TextEncoder();

/** Whether the text is over a limit. It is then refused whole, never cut. */
export const isTooLong = ({ body, title }: NoteText): boolean =>
  title.length > MAX_TITLE_CHARACTERS ||
  // No UTF-16 unit takes more than three bytes, so most text needs no encoding.
  (body.length * 3 > MAX_BODY_BYTES &&
    encoder.encode(body).length > MAX_BODY_BYTES);

/** Whether there is nothing worth creating a **Note** for. */
export const isBlank = ({ body, title }: NoteText): boolean =>
  title.trim() === "" && body.trim() === "";

/** A saved **Note**. */
export const Note = Schema.Struct({
  ...noteText,
  /** Where it is kept. `null` is the private **Inbox**. */
  collection: Schema.NullOr(CollectionId),
  /** When its text was last changed, in milliseconds since 1970. */
  editedAt: Schema.Number,
  id: NoteId,
  revision: Revision,
});
export type Note = typeof Note.Type;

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
  operationId: Schema.String.check(Schema.isUUID()),
});
export type NoteWrite = typeof NoteWrite.Type;

/** What a write produced. Repeating the write returns the same receipt. */
export const NoteReceipt = Schema.Struct({
  editedAt: Schema.Number,
  revision: Revision,
});
export type NoteReceipt = typeof NoteReceipt.Type;

/** Why a write was not applied. The browser keeps its text either way. */
export const RefusalReason = Schema.TaggedUnion({
  /**
   * The owner has as many **Notes** or as much text as one may have. A shorter
   * text goes through, and so does this one once there is room.
   */
  Full: {},
  /**
   * There is no such **Note**, or this **Session** may not see it. The two are
   * never told apart.
   */
  NotFound: {},
  /** The owner saved too often today. It goes through later. */
  Paused: {},
  /** The **Note** changed since `baseRevision`. */
  Stale: { current: Note },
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
