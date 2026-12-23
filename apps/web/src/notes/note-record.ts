import type {
  LabelRename,
  LifecycleState,
  Note,
  NoteLabelChange,
  NoteReceipt,
  NoteStateChange,
  NoteText,
  NoteWrite,
  RefusalReason,
} from "@pingo/domain";
import {
  HOLD_MILLIS,
  isBlank,
  isTooLong,
  isTrashed,
  lifecycleOf,
  NOT_COUNTING,
  sameLabel,
} from "@pingo/domain";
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
  /** In the archive. Searches find it and lists leave it out. */
  archived: Schema.Boolean,
  body: Schema.String,
  /** The **Collection** it is or will be in. `null` is the **Inbox**. */
  collection: Schema.NullOr(Schema.String),
  /**
   * The **Note** it was split from, because this browser's text did not fit
   * there. `null` once the person knows of it, and for any other note.
   */
  copyOf: Schema.NullOr(Schema.String),
  /** Not a **Note** yet: its first automatic save has not happened. */
  draft: Schema.Boolean,
  editedAt: Schema.Number,
  /** When **Trash** erases it. `null` outside, and until the server says. */
  eraseAt: Schema.NullOr(Schema.Number),
  /** `null` with no destination chosen lately. It may be over already. */
  held: Schema.NullOr(Held),
  id: Schema.String,
  /** The names of its **Labels**, sorted. */
  labels: Schema.Array(Schema.String),
  /**
   * Text written here did not fit in this **Note**, and the server keeps it
   * where only a personal browser finds it. False once the person knows.
   */
  preserved: Schema.Boolean,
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

/** What the person did to the **Labels**, as in `NoteLabelChange`. */
export type LabelEdit = Pick<NoteLabelChange, "add" | "remove">;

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
export interface Unconfirmed extends NoteText, Chosen {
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
export type Sending = Omit<NoteWrite, "collection" | "hold"> &
  Chosen & {
    /**
     * Only this write has its text. It goes to be preserved, and the **Note**
     * here went on with the newer one. See `refusedAtWork`.
     */
    readonly aside?: true;
  };

/** Whether no work browser sees what is in a **Collection**, for sure. */
export type IsPrivate = (collection: string | null) => boolean;

/**
 * Everything this browser knows about one **Note**. The functions below are its
 * only transitions, so storage can keep a record and resume it as it was.
 */
export interface NoteRecord {
  /** See `LocalNote`. */
  readonly copyOf?: string | undefined;
  /** Absent in a record from an older app too. */
  readonly held?: Held | undefined;
  readonly id: string;
  /** The change of **Labels** under way. A retry repeats it as it is. */
  readonly labelling?: NoteLabelChange | undefined;
  /**
   * A change of **Labels** that waits for the **Note** to be on the server. It
   * goes apart from the text, so it never becomes part of a conflict.
   */
  readonly labels?: LabelEdit | undefined;
  /** The change of state under way. A retry repeats it as it is. */
  readonly moving?: NoteStateChange | undefined;
  /** See `LocalNote`. */
  readonly preserved?: boolean | undefined;
  readonly refused: Refusal | undefined;
  readonly retrying: boolean;
  /** The newest revision heard from the server. */
  readonly saved: Note | undefined;
  /** The one write under way. A retry repeats it as it is. */
  readonly sending: Sending | undefined;
  readonly unconfirmed: Unconfirmed | undefined;
  /**
   * The move to **Trash** waits while the person can undo it, because this
   * browser could not take it back.
   */
  readonly undoable?: boolean | undefined;
  /** Where the person put it, until the server did the same. */
  readonly wanted?: LifecycleState | undefined;
}

export const emptyRecord = (id: string): NoteRecord => ({
  id,
  refused: undefined,
  retrying: false,
  saved: undefined,
  sending: undefined,
  unconfirmed: undefined,
});

export const sameText = (a: NoteText, b: NoteText) =>
  a.body === b.body && a.title === b.title;

export const newest = (a: Note | undefined, b: Note) =>
  a && a.revision >= b.revision ? a : b;

/** Whether it was in **Trash** before what the person asks for now. */
const isLeavingTrash = ({ moving, saved, wanted }: NoteRecord) =>
  wanted !== undefined &&
  wanted !== "trashed" &&
  (moving?.state === "trashed" || (saved !== undefined && isTrashed(saved)));

/** Where the note is or will be. A record from an older app may not say. */
export const destinationOf = (record: NoteRecord) => {
  const { saved, unconfirmed } = record;
  if (unconfirmed?.collection !== undefined) {
    return unconfirmed.collection;
  }
  // What comes back from **Trash** is in the **Inbox**, wherever it was.
  return isLeavingTrash(record) ? null : (saved?.collection ?? null);
};

const without = (names: readonly string[], others: readonly string[]) =>
  names.filter((name) => !others.some((other) => sameLabel(name, other)));

const edited = (names: readonly string[], edit: LabelEdit | undefined) =>
  edit ? [...without(names, edit.remove), ...without(edit.add, names)] : names;

/** The **Labels** of a **Note** as this browser shows them. */
export const labelsOf = ({
  labelling,
  labels,
  saved,
}: NoteRecord): readonly string[] =>
  [...edited(edited(saved?.labels ?? [], labelling), labels)].sort((a, b) =>
    a.localeCompare(b)
  );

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

/** Whether it holds text, or a move, that the server has not confirmed. */
export const hasUnsentText = ({ sending, unconfirmed }: NoteRecord): boolean =>
  sending !== undefined ||
  (unconfirmed !== undefined &&
    !(unconfirmed.baseRevision === 0 && isBlank(unconfirmed)));

/** Whether it holds anything the server has not confirmed, worth keeping. */
export const isUnsent = (record: NoteRecord): boolean =>
  hasUnsentText(record) ||
  record.labelling !== undefined ||
  record.moving !== undefined ||
  record.wanted !== undefined ||
  // Without a note yet, they are only a choice in an empty editor.
  (record.labels !== undefined && record.saved !== undefined);

/** Whether the device keeps it for the next opening, although it was sent. */
export const isToTell = ({ copyOf }: NoteRecord): boolean =>
  copyOf !== undefined;

/**
 * Whether it is in **Trash** for the person. Text written for a **Note** that
 * another device threw away stays in sight until it has a place of its own.
 */
export const isInTrash = (record: NoteRecord): boolean =>
  record.wanted === undefined
    ? record.saved !== undefined &&
      isTrashed(record.saved) &&
      !hasUnsentText(record)
    : record.wanted === "trashed";

/** Whether it is in the archive for the person. */
export const isArchived = ({ saved, wanted }: NoteRecord): boolean =>
  wanted === undefined ? saved?.archived === true : wanted === "archived";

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
  // Nothing in **Trash** has a destination.
  if (untouched && (collection === here || isInTrash(record))) {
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
  !isTrashed(saved) &&
  unconfirmed?.collection !== undefined &&
  unconfirmed.collection !== (saved.collection ?? null) &&
  isPrivate(unconfirmed.collection);

/** When the next text or move should leave. */
const textDueAt = (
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

/** What leaves next, and when. `undefined` with nothing to send. */
export const nextStep = (
  record: NoteRecord,
  isPrivate: IsPrivate
):
  | { readonly at: number; readonly what: "labels" | "state" | "text" }
  | undefined => {
  const { labels, refused, saved, sending, unconfirmed, wanted } = record;
  if (labels && saved && !(sending || isTrashed(saved))) {
    return { at: 0, what: "labels" };
  }
  if (wanted) {
    // **Trash** and the archive keep the last words too, so they go first.
    const last =
      wanted !== "active" &&
      !(refused || unconfirmed?.moveOnly) &&
      hasUnsentText(record);
    return record.undoable && !last
      ? undefined
      : { at: 0, what: last ? "text" : "state" };
  }
  const at = textDueAt(record, isPrivate);
  return at === undefined ? undefined : { at, what: "text" };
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
    // It would not fit in **Trash** either.
    return { ...record, refused: "TooLong", wanted: undefined };
  }
  const { baseRevision, body, moveOnly, title } = unconfirmed;
  return {
    ...record,
    retrying: false,
    sending: {
      baseRevision,
      body,
      operationId,
      title,
      ...(moveOnly ? {} : { keepBoth: true }),
      // On its way to **Trash**, it must not pass by a place that work sees.
      ...(record.wanted === "trashed" ? {} : chosen(unconfirmed)),
    },
    unconfirmed: { ...unconfirmed, waitingSince: undefined },
  };
};

/** The write under way as it leaves now. */
export const toWrite = (
  { aside: _, revealAt, ...write }: Sending,
  record: NoteRecord | undefined,
  now: number
): NoteWrite => {
  if (revealAt === undefined) {
    return write;
  }
  // The person already chose another place, or **Trash**, and what says so comes
  // right after this one. Nobody may see the note here in between.
  const passing =
    record &&
    (record.wanted === "trashed" || destinationOf(record) !== write.collection);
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
  // The text says nothing about the archive or the Labels.
  const { eraseAt: _, ...rest } = saved ?? {};
  const done = !unconfirmed || sameWrite(unconfirmed, sending);
  return {
    ...record,
    refused: settled ? undefined : record.refused,
    retrying: false,
    saved: newest(saved, {
      ...rest,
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

/**
 * Text typed on a revision goes on from a newer one that says the same. Only a
 * move changed the note, and it did not put it where someone else may see it.
 */
const rebased = (
  unconfirmed: Unconfirmed,
  before: Note | undefined,
  now: Note
): Unconfirmed =>
  before?.revision === unconfirmed.baseRevision &&
  sameText(before, now) &&
  !isTrashed(now) &&
  (now.collection === null || now.collection === before.collection)
    ? { ...unconfirmed, baseRevision: now.revision }
    : unconfirmed;

/** Sends text again that no write carries any more. */
const waiting = (unconfirmed: Unconfirmed): Unconfirmed => ({
  ...unconfirmed,
  waitingSince: unconfirmed.waitingSince ?? unconfirmed.typedAt,
});

/** What was typed since `sending` left. */
const laterText = ({ sending, unconfirmed }: NoteRecord) =>
  unconfirmed && sending && !sameText(unconfirmed, sending)
    ? unconfirmed
    : undefined;

/**
 * The private **Note** that the server made of text its own note could not
 * take. What was typed since goes there too.
 */
export const splitOff = (
  record: NoteRecord,
  copy: Note,
  /** What this browser already knows of it. */
  known: NoteRecord | undefined
): NoteRecord => {
  const later = laterText(record);
  const thrown = record.wanted === "trashed";
  return {
    ...emptyRecord(copy.id),
    // Whoever throws a note away means all of their text.
    ...(thrown ? { wanted: "trashed" } : { copyOf: record.id }),
    saved: newest(known?.saved, copy),
    unconfirmed: later && {
      // A copy starts with exactly the text of that write.
      baseRevision: 1,
      body: later.body,
      moveOnly: false,
      title: later.title,
      typedAt: later.typedAt,
      waitingSince: later.typedAt,
    },
  };
};

/** The text of the write is safe elsewhere. What is left for this **Note**? */
const leftHere = (
  record: NoteRecord,
  saved: Note | undefined,
  { copy }: { readonly copy: Note | null },
  isPrivate: IsPrivate
): Unconfirmed | undefined => {
  const { unconfirmed } = record;
  const later = copy ? undefined : laterText(record);
  if (later) {
    return waiting(later);
  }
  const move =
    saved && unconfirmed && movesOut({ ...record, saved }, isPrivate)
      ? movedOn(unconfirmed, saved)
      : undefined;
  // It waited its turn already, and work sees the note until it leaves.
  return move && { ...move, typedAt: move.typedAt - QUIET_MILLIS };
};

type Refused<Tag> = Extract<RefusalReason, { readonly _tag: Tag }>;

/** The write said nothing about copies, so its text goes once more. */
const asksNow = ({ sending }: NoteRecord) =>
  sending !== undefined && !sending.keepBoth;

/** The **Note** is in **Trash**, or gone for good. */
const refusedGone = (
  record: NoteRecord,
  { copy }: Refused<"NotFound">,
  isPrivate: IsPrivate
): NoteRecord => {
  const { saved, unconfirmed } = record;
  const gone = {
    ...record,
    saved: saved && isTrashed(saved) ? saved : undefined,
    wanted: undefined,
  };
  if (!unconfirmed || unconfirmed.moveOnly) {
    return { ...gone, unconfirmed: undefined };
  }
  if (copy !== undefined) {
    return {
      ...gone,
      unconfirmed: leftHere(record, undefined, { copy }, isPrivate),
    };
  }
  return asksNow(record)
    ? { ...gone, unconfirmed: waiting(unconfirmed) }
    : { ...gone, refused: "NotFound" };
};

/** Another browser changed the **Note** first. */
const refusedStale = (
  record: NoteRecord,
  { copy, current }: Refused<"Stale">,
  isPrivate: IsPrivate
): NoteRecord => {
  const { unconfirmed } = record;
  const saved = newest(record.saved, current);
  const next = { ...record, saved };
  if (record.refused) {
    // Only the move was sent. It is due again on the newer revision.
    return next;
  }
  if (unconfirmed && (unconfirmed.moveOnly || sameText(unconfirmed, saved))) {
    return { ...next, unconfirmed: movedOn(unconfirmed, saved) };
  }
  if (copy !== undefined) {
    return {
      ...next,
      unconfirmed: leftHere(record, saved, { copy }, isPrivate),
    };
  }
  return asksNow(record) && unconfirmed
    ? {
        ...next,
        unconfirmed: rebased(waiting(unconfirmed), record.saved, saved),
      }
    : { ...next, refused: "Stale" };
};

/** Whether the server already has what `sending` would do. */
const isThere = (sending: Sending, current: Note) =>
  sameWrite(current, {
    ...sending,
    ...chosen({ collection: current.collection }),
    ...chosen(sending),
  });

/**
 * The server did not apply the write. `splitOff` takes the text with it if the
 * server made a copy. Otherwise whatever was typed stays.
 */
export const refused = (
  record: NoteRecord,
  reason: RefusalReason,
  isPrivate: IsPrivate
): NoteRecord => {
  const { sending } = record;
  // Both sides did the same thing, so there is nothing to lose.
  if (reason._tag === "Stale" && sending && isThere(sending, reason.current)) {
    return confirmed(record, reason.current);
  }
  const answered = (): NoteRecord => {
    switch (reason._tag) {
      case "NotFound":
        return refusedGone(record, reason, isPrivate);
      case "Stale":
        return refusedStale(record, reason, isPrivate);
      case "LabelsFull":
        // Only said about Labels, which no write carries.
        return record;
      default:
        return { ...record, refused: reason._tag, wanted: undefined };
    }
  };
  return { ...answered(), retrying: false, sending: undefined };
};

/** What a move that waits turns into once the server says where the note is. */
const heardWaiting = (record: NoteRecord, saved: Note) => {
  const { refused: refusal, sending, unconfirmed, wanted } = record;
  if (!unconfirmed || sending || refusal) {
    return unconfirmed;
  }
  if (!unconfirmed.moveOnly) {
    return rebased(unconfirmed, record.saved, saved);
  }
  if (!isTrashed(saved)) {
    return movedOn(unconfirmed, saved);
  }
  // It goes back to its place after it comes out of **Trash**, if it does.
  return wanted === "active" ? unconfirmed : undefined;
};

/**
 * The server pushed a revision. It only shows once no text here is unsent. A
 * move that waits goes on from it.
 */
export const heard = (record: NoteRecord, note: Note): NoteRecord => {
  // At the same revision the server's word wins: an older app kept less of it.
  const saved =
    record.saved && record.saved.revision > note.revision ? record.saved : note;
  return { ...record, saved, unconfirmed: heardWaiting(record, saved) };
};

/**
 * The person moved the **Note** to **Trash** or the archive. Text the server
 * cannot take has no place there, so it stays.
 */
export const putAway = (
  record: NoteRecord,
  where: "archived" | "trashed"
): NoteRecord =>
  record.refused ||
  isInTrash(record) ||
  (where === "archived" && isArchived(record)) ||
  !(record.saved || hasUnsentText(record))
    ? record
    : {
        ...record,
        copyOf: where === "trashed" ? undefined : record.copyOf,
        wanted: where,
      };

/** Where a **Note** was before it was put away. */
export interface Origin {
  readonly archived: boolean;
  readonly collection: string | null;
}

/**
 * The person took it back. `origin` is where it was, for an undo that shows it
 * to nobody. It never matters if the server has not heard of the move yet.
 */
export const takenBack = (
  record: NoteRecord,
  { archived, collection }: Origin,
  now: number
): NoteRecord => {
  const { moving, saved, unconfirmed, wanted } = record;
  if (wanted !== undefined && wanted !== "active" && !moving) {
    return { ...record, undoable: undefined, wanted: undefined };
  }
  const state = moving?.state ?? (saved && lifecycleOf(saved));
  if (state === undefined || state === "active") {
    return record;
  }
  const next: NoteRecord = {
    ...record,
    wanted: archived && state === "trashed" ? "archived" : "active",
  };
  return state === "archived" || unconfirmed || !saved || collection === null
    ? next
    : {
        ...next,
        unconfirmed: {
          baseRevision: saved.revision,
          body: saved.body,
          collection,
          moveOnly: true,
          title: saved.title,
          typedAt: now,
          waitingSince: now,
        },
      };
};

/** The person changed the **Labels**. Only what differs is sent. */
export const labelled = (record: NoteRecord, edit: LabelEdit): NoteRecord => {
  const { labelling, saved } = record;
  const here = labelsOf(record);
  const next = edited(here, edit);
  if (next.length === here.length && without(next, here).length === 0) {
    return record;
  }
  const sent = edited(saved?.labels ?? [], labelling);
  const labels = { add: without(next, sent), remove: without(sent, next) };
  return {
    ...record,
    labels: labels.add.length + labels.remove.length === 0 ? undefined : labels,
  };
};

export const startLabels = (
  record: NoteRecord,
  operationId: string
): NoteRecord =>
  record.labels
    ? {
        ...record,
        labelling: { ...record.labels, operationId },
        labels: undefined,
        retrying: false,
      }
    : record;

/** The server answered to `labelling`. Without a **Note**, it took none. */
export const labelsTold = (
  record: NoteRecord,
  note: Note | undefined
): NoteRecord => {
  const next = { ...record, labelling: undefined, retrying: false };
  return note ? heard(next, note) : next;
};

const renamedIn = (
  names: readonly string[],
  { from, to }: { readonly from: string; readonly to: string | undefined }
) =>
  names.flatMap((name) => {
    if (!sameLabel(name, from)) {
      return [name];
    }
    return to === undefined ? [] : [to];
  });

/**
 * A **Label** has another name, or none any more. The change under way says so
 * too. If it already arrived, the server knows it by its ID and reads no names.
 */
export const labelChanged = (
  record: NoteRecord,
  change: Pick<LabelRename, "from"> & { readonly to: string | undefined }
): NoteRecord => {
  const { labelling, labels, saved } = record;
  const names = [saved?.labels, labelling?.add, labels?.add, labels?.remove];
  if (!names.flat().some((name) => name && sameLabel(name, change.from))) {
    return record;
  }
  const inEdit = <Edit extends LabelEdit>(edit: Edit | undefined) =>
    edit && {
      ...edit,
      add: renamedIn(edit.add, change),
      remove: renamedIn(edit.remove, change),
    };
  return {
    ...record,
    labelling: inEdit(labelling),
    labels: inEdit(labels),
    saved:
      saved?.labels === undefined
        ? saved
        : { ...saved, labels: renamedIn(saved.labels, change) },
  };
};

export const startMove = (
  record: NoteRecord,
  operationId: string
): NoteRecord =>
  record.wanted
    ? {
        ...record,
        // The archive takes it from nobody, so work still waits as before.
        held: record.wanted === "archived" ? record.held : undefined,
        moving: { operationId, state: record.wanted },
        retrying: false,
      }
    : record;

/** The server did what `moving` asked, and this is the **Note** now. */
export const moved = (record: NoteRecord, note: Note): NoteRecord => {
  const { moving, wanted } = record;
  return moving
    ? heard(
        {
          ...record,
          moving: undefined,
          retrying: false,
          // The person may have changed their mind since.
          wanted: wanted === moving.state ? undefined : wanted,
        },
        note
      )
    : record;
};

/**
 * The server has no such **Note**, in **Trash** or out of it. Only text it never
 * got is left. `undefined` without any.
 */
export const gone = (record: NoteRecord): NoteRecord | undefined =>
  record.unconfirmed && !record.unconfirmed.moveOnly && hasUnsentText(record)
    ? {
        ...record,
        copyOf: undefined,
        labelling: undefined,
        labels: undefined,
        moving: undefined,
        saved: undefined,
        wanted: undefined,
      }
    : undefined;

/**
 * Its **Collection** was deleted. The server put what it had there in the
 * **Inbox**, and does the same with a write that is on its way, which stays as
 * it is because a retry repeats it.
 */
export const detached = (
  record: NoteRecord,
  collection: string
): NoteRecord => {
  const { held, saved, sending, unconfirmed } = record;
  const wasThere = saved?.collection === collection;
  const waits =
    unconfirmed?.collection === collection &&
    sending?.collection !== collection;
  if (!(wasThere || waits || held?.back === collection)) {
    return record;
  }
  const undoable = held?.back === collection ? { ...held, back: null } : held;
  const next = {
    ...record,
    // With nowhere to show it, there is nothing to undo.
    held: destinationOf(record) === collection ? undefined : undoable,
    saved: wasThere ? { ...saved, collection: null } : saved,
  };
  if (!waits) {
    return next;
  }
  const done =
    unconfirmed.moveOnly && !sending && next.saved?.collection === null;
  return {
    ...next,
    unconfirmed: done ? undefined : { ...unconfirmed, collection: null },
  };
};

/** The person knows that it is a copy, or that there is one. */
export const told = (record: NoteRecord): NoteRecord =>
  record.copyOf === undefined && !record.preserved
    ? record
    : { ...record, copyOf: undefined, preserved: undefined };

/**
 * A record from an earlier window. Text that was refused before there were
 * copies is sent once more, to become one. So is what a limit refused.
 */
export const resumed = (
  record: NoteRecord,
  known: NoteRecord | undefined
): NoteRecord => {
  const {
    labelling,
    moving,
    refused: refusal,
    saved,
    sending,
    unconfirmed,
  } = record;
  const again =
    unconfirmed !== undefined && refusal !== undefined && refusal !== "TooLong";
  return {
    ...record,
    refused: again ? undefined : refusal,
    retrying: (sending ?? moving ?? labelling) !== undefined,
    saved: saved ? newest(known?.saved, saved) : known?.saved,
    unconfirmed: again ? waiting(unconfirmed) : unconfirmed,
  };
};

/**
 * What `here` becomes with what another window left of the same **Note**.
 * `undefined` if both have text of their own, which one note cannot hold.
 */
export const joined = (
  here: NoteRecord,
  { unconfirmed: theirs }: NoteRecord,
  now: number
): NoteRecord | undefined => {
  if (!theirs) {
    return here;
  }
  const { saved, unconfirmed: mine } = here;
  const move =
    mine?.collection === undefined && theirs.collection !== undefined
      ? { collection: theirs.collection }
      : {};
  const isKnown =
    theirs.moveOnly ||
    sameText(theirs, textOf(here)) ||
    (saved !== undefined && sameText(theirs, saved));
  if (isKnown) {
    return typed(here, move, now);
  }
  // Only a move is here, of the very text that they went on from.
  return mine?.moveOnly && mine.baseRevision === theirs.baseRevision
    ? typed(here, { ...move, body: theirs.body, title: theirs.title }, now)
    : undefined;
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
  if (record.sending || record.moving || record.labelling) {
    return { _tag: "Sending", retrying: record.retrying };
  }
  return {
    _tag:
      record.unconfirmed || record.wanted || record.labels
        ? "LocalOnly"
        : "Confirmed",
  };
};

export const toLocalNote = (record: NoteRecord): LocalNote => {
  const { id, saved, sending, unconfirmed } = record;
  const { body, title } = textOf(record);
  return {
    archived: isArchived(record),
    body,
    collection: destinationOf(record),
    copyOf: record.copyOf ?? null,
    draft: !(saved || sending || unconfirmed?.baseRevision),
    // A move is no edit.
    editedAt:
      (unconfirmed?.moveOnly ? saved?.editedAt : unconfirmed?.typedAt) ??
      saved?.editedAt ??
      0,
    eraseAt: saved?.eraseAt ?? null,
    held: record.held ?? null,
    id,
    labels: labelsOf(record),
    preserved: record.preserved === true,
    reach: [
      saved?.collection ?? null,
      ...(sending?.collection === undefined ? [] : [sending.collection]),
    ],
    state: stateOf(record),
    title,
  };
};
