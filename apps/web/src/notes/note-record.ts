import type {
  Note,
  NoteReceipt,
  NoteText,
  NoteWrite,
  RefusalReason,
} from "@pingo/domain";
import { isBlank, isTooLong } from "@pingo/domain";
import { Schema } from "effect";

/** Text is sent after this long without typing. */
const QUIET_MILLIS = 800;
/** Continuous typing is sent at least this often. */
const LONGEST_WAIT_MILLIS = 5000;

/** Where this browser's text for a **Note** stands with the server. */
export const NoteState = Schema.TaggedUnion({
  /** The server has exactly this text. */
  Confirmed: {},
  /** Typed here and not sent yet. */
  LocalOnly: {},
  /** The server said no. The text stays here and is not sent again. */
  Refused: { reason: Schema.Literals(["NotFound", "Stale", "TooLong"]) },
  /** A write is under way. `retrying` once an attempt got no answer. */
  Sending: { retrying: Schema.Boolean },
});
export type NoteState = typeof NoteState.Type;

/** A **Note** as this browser shows it: its own unsent text wins. */
export const LocalNote = Schema.Struct({
  body: Schema.String,
  /** Not a **Note** yet: its first automatic save has not happened. */
  draft: Schema.Boolean,
  editedAt: Schema.Number,
  id: Schema.String,
  state: NoteState,
  title: Schema.String,
});
export type LocalNote = typeof LocalNote.Type;

/** Text the server has not confirmed. */
interface Unconfirmed extends NoteText {
  readonly baseRevision: number;
  readonly typedAt: number;
  /** When typing that no write carries yet started. */
  readonly waitingSince: number | undefined;
}

/**
 * Everything this browser knows about one **Note**. The functions below are its
 * only transitions, so storage can keep a record and resume it as it was.
 */
export interface NoteRecord {
  readonly id: string;
  readonly refused: RefusalReason["_tag"] | undefined;
  readonly retrying: boolean;
  /** The newest revision heard from the server. */
  readonly saved: Note | undefined;
  /** The one write under way. A retry repeats it as it is. */
  readonly sending: NoteWrite | undefined;
  readonly unconfirmed: Unconfirmed | undefined;
}

export const emptyRecord = (id: string): NoteRecord => ({
  id,
  refused: undefined,
  retrying: false,
  saved: undefined,
  sending: undefined,
  unconfirmed: undefined,
});

const sameText = (a: NoteText, b: NoteText) =>
  a.body === b.body && a.title === b.title;

const newest = (a: Note | undefined, b: Note) =>
  a && a.revision >= b.revision ? a : b;

export const textOf = ({ saved, unconfirmed }: NoteRecord): NoteText =>
  unconfirmed ?? saved ?? { body: "", title: "" };

/** Whether it holds text the server has not confirmed, worth keeping. */
export const isUnsent = ({ sending, unconfirmed }: NoteRecord): boolean =>
  sending !== undefined ||
  (unconfirmed !== undefined &&
    !(unconfirmed.baseRevision === 0 && isBlank(unconfirmed)));

/** The person changed the text. */
export const typed = (
  record: NoteRecord,
  change: Partial<NoteText>,
  now: number
): NoteRecord => {
  const { body, title } = { ...textOf(record), ...change };
  if (sameText({ body, title }, textOf(record))) {
    return record;
  }
  const { saved, sending, unconfirmed } = record;
  // A shorter text deserves another try. The other refusals are about the note.
  const refused = record.refused === "TooLong" ? undefined : record.refused;
  if (saved && !sending && !refused && sameText({ body, title }, saved)) {
    return { ...record, refused, unconfirmed: undefined };
  }
  return {
    ...record,
    refused,
    unconfirmed: {
      baseRevision: unconfirmed?.baseRevision ?? saved?.revision ?? 0,
      body,
      title,
      typedAt: now,
      waitingSince: unconfirmed?.waitingSince ?? now,
    },
  };
};

/** When the next write should leave, or `undefined` with nothing to send. */
export const dueAt = (record: NoteRecord): number | undefined => {
  const { refused, sending, unconfirmed } = record;
  if (refused || sending || unconfirmed?.waitingSince === undefined) {
    return;
  }
  // Blank text never creates a note, but it may clear one.
  if (unconfirmed.baseRevision === 0 && isBlank(unconfirmed)) {
    return;
  }
  return Math.min(
    unconfirmed.typedAt + QUIET_MILLIS,
    unconfirmed.waitingSince + LONGEST_WAIT_MILLIS
  );
};

/** Puts the current text in a new write. Later typing waits for the next one. */
export const startWrite = (
  record: NoteRecord,
  operationId: string
): NoteRecord => {
  const { unconfirmed } = record;
  if (!unconfirmed) {
    return record;
  }
  if (isTooLong(unconfirmed)) {
    return { ...record, refused: "TooLong" };
  }
  const { baseRevision, body, title } = unconfirmed;
  return {
    ...record,
    retrying: false,
    sending: { baseRevision, body, operationId, title },
    unconfirmed: { ...unconfirmed, waitingSince: undefined },
  };
};

/** An attempt got no answer. The same write is tried again. */
export const stalled = (record: NoteRecord): NoteRecord => ({
  ...record,
  retrying: true,
});

/** The server has the text of the write under way. */
export const confirmed = (
  record: NoteRecord,
  { editedAt, revision }: NoteReceipt
): NoteRecord => {
  const { id, saved, sending, unconfirmed } = record;
  if (!sending) {
    return record;
  }
  const { body, title } = sending;
  const done = !unconfirmed || sameText(unconfirmed, sending);
  return {
    ...record,
    retrying: false,
    saved: newest(saved, { body, editedAt, id, revision, title }),
    sending: undefined,
    unconfirmed: done
      ? undefined
      : {
          ...unconfirmed,
          baseRevision: revision,
          waitingSince: unconfirmed.waitingSince ?? unconfirmed.typedAt,
        },
  };
};

/** The server applied nothing. Whatever was typed stays. */
export const refused = (
  record: NoteRecord,
  reason: RefusalReason
): NoteRecord => {
  if (reason._tag === "Stale") {
    const { current } = reason;
    // Both sides wrote the same thing, so there is nothing to lose.
    if (record.sending && sameText(current, record.sending)) {
      return confirmed(record, current);
    }
    return {
      ...record,
      refused: "Stale",
      retrying: false,
      saved: newest(record.saved, current),
      sending: undefined,
    };
  }
  return {
    ...record,
    refused: reason._tag,
    retrying: false,
    sending: undefined,
  };
};

/** The server pushed a revision. It only shows once nothing here is unsent. */
export const heard = (record: NoteRecord, note: Note): NoteRecord => ({
  ...record,
  saved: newest(record.saved, note),
});

/** The person gave up the text the server refused. */
export const discarded = (record: NoteRecord): NoteRecord => ({
  ...record,
  refused: undefined,
  unconfirmed: undefined,
});

const stateOf = (record: NoteRecord): NoteState => {
  if (record.refused) {
    return { _tag: "Refused", reason: record.refused };
  }
  if (record.sending) {
    return { _tag: "Sending", retrying: record.retrying };
  }
  return { _tag: record.unconfirmed ? "LocalOnly" : "Confirmed" };
};

export const toLocalNote = (record: NoteRecord): LocalNote => {
  const { id, saved, sending, unconfirmed } = record;
  const { body, title } = textOf(record);
  return {
    body,
    draft: !(saved || sending || unconfirmed?.baseRevision),
    editedAt: unconfirmed?.typedAt ?? saved?.editedAt ?? 0,
    id,
    state: stateOf(record),
    title,
  };
};
