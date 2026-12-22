import type {
  Note,
  NoteReceipt,
  NoteText,
  NoteWrite,
  RefusalReason,
} from "@pingo/domain";
import { HOLD_MILLIS, isBlank, isTooLong, NOT_COUNTING } from "@pingo/domain";
import { Schema } from "effect";

/** Text is sent after this long without typing. */
const QUIET_MILLIS = 800;
/** Continuous typing is sent at least this often. */
const LONGEST_WAIT_MILLIS = 5000;

/** Why the server said no. */
export const Refusal = Schema.Literals([
  "Full",
  "NotFound",
  "Paused",
  "Stale",
  "TooLong",
]);
export type Refusal = typeof Refusal.Type;

/** Where this browser's text for a **Note** stands with the server. */
export const NoteState = Schema.TaggedUnion({
  /** The server has exactly this text. */
  Confirmed: {},
  /** Typed here and not sent yet. */
  LocalOnly: {},
  /**
   * The server said no. The text stays here. It is only sent again after `Full`
   * and `Paused`, see `triedAgain`.
   */
  Refused: { reason: Refusal },
  /** A write is under way. `retrying` once an attempt got no answer. */
  Sending: { retrying: Schema.Boolean },
});
export type NoteState = typeof NoteState.Type;

/**
 * The person just sent the **Note** to a **Collection** and can still undo. The
 * server keeps it from work browsers for as long.
 */
const Held = Schema.Struct({
  /** Where undoing takes it: the last place it was in for good. */
  back: Schema.NullOr(Schema.String),
  /** It never quite left, so work may see it all along. */
  seen: Schema.optionalKey(Schema.Boolean),
  /** `NOT_COUNTING` while there is nothing to show. */
  until: Schema.Number,
});
type Held = typeof Held.Type;

/** A **Note** as this browser shows it: its own unsent text wins. */
export const LocalNote = Schema.Struct({
  body: Schema.String,
  /** The **Collection** it is or will be in. `null` is the **Inbox**. */
  collection: Schema.NullOr(Schema.String),
  /** Not a **Note** yet: its first automatic save has not happened. */
  draft: Schema.Boolean,
  editedAt: Schema.Number,
  /** `null` with no destination chosen lately. It may be over already. */
  held: Schema.NullOr(Held),
  id: Schema.String,
  /**
   * Every place where the server has it, or may have it since a write that got
   * no answer yet. The **Inbox** if it is not on the server.
   */
  reach: Schema.Array(Schema.NullOr(Schema.String)),
  state: NoteState,
  title: Schema.String,
});
export type LocalNote = typeof LocalNote.Type;

/** What a person can change about a **Note**. */
export interface NoteChange extends Partial<NoteText> {
  readonly collection?: string | null;
}

interface Chosen {
  /**
   * The destination the person chose. Absent while they chose none, and in a
   * record from before **Collections** existed: the note stays where it is.
   */
  readonly collection?: string | null;
  /** When the time to undo that choice ends. */
  readonly revealAt?: number;
}

/** Text or a destination that the server has not confirmed. */
interface Unconfirmed extends NoteText, Chosen {
  readonly baseRevision: number;
  /**
   * The text is still the one of `baseRevision`, so a newer one may replace it.
   * Absent in a record from an older app, where nobody knows.
   */
  readonly moveOnly?: boolean;
  readonly typedAt: number;
  /** When typing that no write carries yet started. */
  readonly waitingSince: number | undefined;
}

/** A write under way. What is left of the hold is only known when it leaves. */
export type Sending = Omit<NoteWrite, "collection" | "hold"> & Chosen;

/** Whether no work browser sees what is in a **Collection**, for sure. */
export type IsPrivate = (collection: string | null) => boolean;

/**
 * Everything this browser knows about one **Note**. The functions below are its
 * only transitions, so storage can keep a record and resume it as it was.
 */
export interface NoteRecord {
  /** Absent in a record from an older app too. */
  readonly held?: Held | undefined;
  readonly id: string;
  readonly refused: RefusalReason["_tag"] | undefined;
  readonly retrying: boolean;
  /** The newest revision heard from the server. */
  readonly saved: Note | undefined;
  /** The one write under way. A retry repeats it as it is. */
  readonly sending: Sending | undefined;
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

/** Where the note is or will be. A record from an older app may not say. */
const destinationOf = ({ saved, unconfirmed }: NoteRecord) =>
  unconfirmed?.collection === undefined
    ? (saved?.collection ?? null)
    : unconfirmed.collection;

/** Only a chosen destination is sent, so typing never moves a note. */
const chosen = ({
  collection,
  revealAt,
}: {
  readonly collection?: string | null | undefined;
  readonly revealAt?: number | undefined;
}): Chosen => ({
  ...(collection === undefined ? {} : { collection }),
  ...(revealAt === undefined ? {} : { revealAt }),
});

/** Whether both would leave the note with the same text in the same place. */
const sameWrite = (a: NoteText & NoteChange, b: NoteText & NoteChange) =>
  sameText(a, b) && a.collection === b.collection;

export const textOf = ({ saved, unconfirmed }: NoteRecord): NoteText =>
  unconfirmed ?? saved ?? { body: "", title: "" };

/** Whether it holds text the server has not confirmed, worth keeping. */
export const isUnsent = ({ sending, unconfirmed }: NoteRecord): boolean =>
  sending !== undefined ||
  (unconfirmed !== undefined &&
    !(unconfirmed.baseRevision === 0 && isBlank(unconfirmed)));

const isRunning = (held: Held | undefined, now: number): held is Held =>
  held !== undefined && held.until > now;

/** The time to undo sending a note to `collection`, if there is any. */
const heldIn = (
  record: NoteRecord,
  collection: string | null,
  now: number
): Held | undefined => {
  const { held, saved, sending } = record;
  const kept = saved !== undefined && collection === (saved.collection ?? null);
  // A choice made during another replaces it. Undoing skips the one between,
  // because nobody at work saw the note there.
  const back = isRunning(held, now) ? held.back : destinationOf(record);
  const returns =
    collection === back ||
    // Never left, as far as the server knows, so its hold is not a new one.
    (kept && !sending);
  return collection === null || returns
    ? undefined
    : { back, until: now + HOLD_MILLIS, ...(kept ? { seen: true } : {}) };
};

/** A hold counts down only while there is something to show. */
const counting = (
  held: Held | undefined,
  blank: boolean,
  now: number
): Held | undefined =>
  !isRunning(held, now) || blank === (held.until === NOT_COUNTING)
    ? held
    : { ...held, until: blank ? NOT_COUNTING : now + HOLD_MILLIS };

/** The person changed the text or chose a destination. */
export const typed = (
  record: NoteRecord,
  change: NoteChange,
  now: number
): NoteRecord => {
  const { body, title } = { ...textOf(record), ...change };
  const untouched = sameText({ body, title }, textOf(record));
  const here = destinationOf(record);
  const collection = change.collection === undefined ? here : change.collection;
  if (untouched && collection === here) {
    return record;
  }
  const { saved, sending, unconfirmed } = record;
  const moved = collection !== here;
  const before = moved ? heldIn(record, collection, now) : record.held;
  const held = counting(before, isBlank({ body, title }), now);
  // Another text deserves another try. The other refusals are about the note.
  const isAboutText =
    record.refused === "TooLong" ||
    record.refused === "Full" ||
    record.refused === "Paused";
  const refused = isAboutText && !untouched ? undefined : record.refused;
  if (
    saved &&
    !sending &&
    !refused &&
    sameText({ body, title }, saved) &&
    collection === (saved.collection ?? null)
  ) {
    return { ...record, held, refused, unconfirmed: undefined };
  }
  return {
    ...record,
    held,
    refused,
    unconfirmed: {
      ...chosen(
        moved || held !== before
          ? { collection, revealAt: held?.until ?? now }
          : (unconfirmed ?? {})
      ),
      baseRevision: unconfirmed?.baseRevision ?? saved?.revision ?? 0,
      body,
      moveOnly:
        untouched &&
        (unconfirmed ? unconfirmed.moveOnly === true : saved !== undefined),
      title,
      typedAt: now,
      waitingSince: unconfirmed?.waitingSince ?? now,
    },
  };
};

/**
 * The destination that still has to reach the server although the text was
 * refused. Taking a note away from work cannot wait for a conflict to be
 * settled. Showing one there can, because its saved text may be news here.
 */
const movesOut = (
  { refused: refusal, saved, unconfirmed }: NoteRecord,
  isPrivate: IsPrivate
): boolean =>
  refusal !== "NotFound" &&
  saved !== undefined &&
  unconfirmed?.collection !== undefined &&
  unconfirmed.collection !== (saved.collection ?? null) &&
  isPrivate(unconfirmed.collection);

/** When the next write should leave, or `undefined` with nothing to send. */
export const dueAt = (
  record: NoteRecord,
  isPrivate: IsPrivate
): number | undefined => {
  const { refused, sending, unconfirmed } = record;
  if (sending || !unconfirmed) {
    return;
  }
  if (refused) {
    return movesOut(record, isPrivate) ? unconfirmed.typedAt : undefined;
  }
  if (unconfirmed.waitingSince === undefined) {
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

/**
 * Puts the current text in a new write, or only the destination under the saved
 * text if this one was refused. Later typing waits for the next one.
 */
export const startWrite = (
  record: NoteRecord,
  operationId: string
): NoteRecord => {
  const { saved, unconfirmed } = record;
  if (!unconfirmed) {
    return record;
  }
  if (record.refused) {
    return saved
      ? {
          ...record,
          retrying: false,
          sending: {
            baseRevision: saved.revision,
            body: saved.body,
            operationId,
            title: saved.title,
            ...chosen(unconfirmed),
          },
        }
      : record;
  }
  if (isTooLong(unconfirmed)) {
    return { ...record, refused: "TooLong" };
  }
  const { baseRevision, body, title } = unconfirmed;
  return {
    ...record,
    retrying: false,
    sending: {
      baseRevision,
      body,
      operationId,
      title,
      ...chosen(unconfirmed),
    },
    unconfirmed: { ...unconfirmed, waitingSince: undefined },
  };
};

/** The write under way as it leaves now. */
export const toWrite = (
  { revealAt, ...write }: Sending,
  record: NoteRecord | undefined,
  now: number
): NoteWrite => {
  if (revealAt === undefined) {
    return write;
  }
  // The person already chose another place, and the write that says so comes
  // right after this one. Nobody may see the note here in between.
  const passing = record && destinationOf(record) !== write.collection;
  return {
    ...write,
    hold: passing
      ? HOLD_MILLIS
      : Math.min(HOLD_MILLIS, Math.max(0, revealAt - now)),
  };
};

/** An attempt got no answer. The same write is tried again. */
export const stalled = (record: NoteRecord): NoteRecord => ({
  ...record,
  retrying: true,
});

/**
 * A move with no text of its own goes on from a newer revision. Nothing is left
 * of it if the note is there already.
 */
const movedOn = (
  { collection, revealAt, typedAt, waitingSince }: Unconfirmed,
  { body, collection: here = null, revision, title }: Note
): Unconfirmed | undefined =>
  collection === undefined || collection === here
    ? undefined
    : {
        ...chosen({ collection, revealAt }),
        baseRevision: revision,
        body,
        moveOnly: true,
        title,
        typedAt,
        waitingSince: waitingSince ?? typedAt,
      };

/** What is left to send after `sending` got there as `revision`. */
const leftAfter = (
  { collection, revealAt, ...text }: Unconfirmed,
  sending: Sending,
  revision: number
): Unconfirmed => {
  const moveOnly = sameText(text, sending);
  const arrived =
    collection === sending.collection && revealAt === sending.revealAt;
  return {
    ...text,
    ...(arrived ? {} : chosen({ collection, revealAt })),
    // Refused text stays on the revision it was written on.
    baseRevision:
      moveOnly || text.baseRevision === sending.baseRevision
        ? revision
        : text.baseRevision,
    moveOnly,
    waitingSince: text.waitingSince ?? text.typedAt,
  };
};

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
  const collection =
    sending.collection === undefined
      ? (saved?.collection ?? null)
      : sending.collection;
  const settled = !unconfirmed || sameText(unconfirmed, sending);
  const done = !unconfirmed || sameWrite(unconfirmed, sending);
  return {
    ...record,
    refused: settled ? undefined : record.refused,
    retrying: false,
    saved: newest(saved, {
      body,
      collection,
      editedAt,
      id,
      revision,
      title,
    }),
    sending: undefined,
    unconfirmed: done ? undefined : leftAfter(unconfirmed, sending, revision),
  };
};

/** A limit of the owner may have passed, so the refused text is due again. */
export const triedAgain = (record: NoteRecord): NoteRecord => {
  const { refused: refusal, unconfirmed } = record;
  return unconfirmed && (refusal === "Full" || refusal === "Paused")
    ? {
        ...record,
        refused: undefined,
        unconfirmed: { ...unconfirmed, waitingSince: unconfirmed.typedAt },
      }
    : record;
};

/** The server applied nothing. Whatever was typed stays. */
export const refused = (
  record: NoteRecord,
  reason: RefusalReason
): NoteRecord => {
  if (reason._tag === "Stale") {
    const { current } = reason;
    // Both sides wrote the same thing, so there is nothing to lose.
    if (
      record.sending &&
      sameWrite(current, {
        ...record.sending,
        ...chosen({ collection: current.collection }),
        ...chosen(record.sending),
      })
    ) {
      return confirmed(record, current);
    }
    const saved = newest(record.saved, current);
    const next = { ...record, retrying: false, saved, sending: undefined };
    if (record.refused) {
      // Only the move was sent. It is due again on the newer revision.
      return next;
    }
    const { unconfirmed } = record;
    return unconfirmed && (unconfirmed.moveOnly || sameText(unconfirmed, saved))
      ? { ...next, unconfirmed: movedOn(unconfirmed, saved) }
      : { ...next, refused: "Stale" };
  }
  return {
    ...record,
    refused: reason._tag,
    retrying: false,
    sending: undefined,
  };
};

/**
 * The server pushed a revision. It only shows once no text here is unsent. A
 * move that waits goes on from it.
 */
export const heard = (record: NoteRecord, note: Note): NoteRecord => {
  const { refused: refusal, sending, unconfirmed } = record;
  // At the same revision the server's word wins: an older app kept less of it.
  const saved =
    record.saved && record.saved.revision > note.revision ? record.saved : note;
  return {
    ...record,
    saved,
    unconfirmed:
      unconfirmed?.moveOnly && !sending && !refusal
        ? movedOn(unconfirmed, saved)
        : unconfirmed,
  };
};

/**
 * The person gave up the text the server refused. Taking the note away from
 * work is not part of that.
 */
export const discarded = (
  record: NoteRecord,
  isPrivate: IsPrivate
): NoteRecord => {
  const { saved, unconfirmed } = record;
  return {
    ...record,
    refused: undefined,
    unconfirmed:
      saved && unconfirmed && movesOut(record, isPrivate)
        ? movedOn(unconfirmed, saved)
        : undefined,
  };
};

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
    collection: destinationOf(record),
    draft: !(saved || sending || unconfirmed?.baseRevision),
    editedAt: unconfirmed?.typedAt ?? saved?.editedAt ?? 0,
    held: record.held ?? null,
    id,
    reach: [
      saved?.collection ?? null,
      ...(sending?.collection === undefined ? [] : [sending.collection]),
    ],
    state: stateOf(record),
    title,
  };
};
