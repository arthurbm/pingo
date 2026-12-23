import type { Collection, NoteText, RefusalReason } from "@pingo/domain";
import { isBlank } from "@pingo/domain";
import type { NoteChange, NoteRecord, Sending } from "./note-record.ts";
import {
  destinationOf,
  gone,
  newest,
  refused,
  sameText,
  textOf,
  typed,
} from "./note-record.ts";

/*
 * Where a `NoteRecord` of a work browser goes another way. It has no **Inbox**,
 * no copies and no device: the server keeps what does not fit, and whatever the
 * server did not confirm is only in the memory of this page.
 */

/** Whether a new **Note**, even an empty one, still needs a **Collection**. */
export const needsCollection = (record: NoteRecord): boolean =>
  !(record.saved || record.sending) && destinationOf(record) === null;

/** `typed`, where a new **Note** has no **Inbox** to start in or go back to. */
export const typedAtWork = (
  record: NoteRecord,
  change: NoteChange,
  now: number,
  /** The **Collection** to start in. `undefined` if there are several. */
  only: string | undefined
): NoteRecord => {
  const starts = needsCollection(record) && change.collection === undefined;
  const next = typed(
    record,
    starts && only !== undefined ? { ...change, collection: only } : change,
    now
  );
  if (next.held?.back !== null || !next.unconfirmed) {
    return next;
  }
  // It is on a work screen already, so there is no first time to wait for.
  const { revealAt: _, ...unconfirmed } = next.unconfirmed;
  return { ...next, held: undefined, unconfirmed };
};

/**
 * With these **Collections** left. An undo that leads to one that was deleted
 * would only be refused, and take the **Note** off the screen.
 */
export const withWayBackIn = (
  record: NoteRecord,
  collections: readonly Collection[]
): NoteRecord =>
  record.held && !collections.some(({ id }) => id === record.held?.back)
    ? { ...record, held: undefined }
    : record;

/** Two texts that have nowhere else to go, as one. */
const joined = (a: NoteText | undefined, b: NoteText): NoteText =>
  a
    ? {
        body: [a.body, b.title, b.body].filter(Boolean).join("\n\n"),
        title: a.title,
      }
    : { body: b.body, title: b.title };

/** Gives the text of a write that nobody took back to the editor. */
const takenIn = (record: NoteRecord, sending: Sending): NoteRecord => ({
  ...record,
  unconfirmed: {
    baseRevision: sending.baseRevision,
    typedAt: record.saved?.editedAt ?? 0,
    waitingSince: undefined,
    ...record.unconfirmed,
    ...joined(record.unconfirmed, sending),
    moveOnly: false,
  },
});

/**
 * `refused`, where the server kept the text of a conflict and says no more. The
 * editor goes on with the newer version. What was typed on the old one since
 * the write left goes to be preserved too, at once and by itself, or every
 * later save would conflict again and leave one more copy.
 */
export const refusedAtWork = (
  record: NoteRecord,
  reason: RefusalReason,
  operationId: string
): NoteRecord => {
  const { sending, unconfirmed } = record;
  const isPrivate = () => false;
  const next = refused(record, reason, isPrivate);
  if (!sending) {
    return next;
  }
  if (reason._tag !== "Stale" || reason.copy === undefined) {
    return sending.aside
      ? refused(takenIn(record, sending), reason, isPrivate)
      : next;
  }
  const { current } = reason;
  if (sameText(sending, current)) {
    // Nothing was kept elsewhere, and what came later goes on from there.
    return next.unconfirmed
      ? {
          ...next,
          unconfirmed: { ...next.unconfirmed, baseRevision: current.revision },
        }
      : next;
  }
  // Nobody keeps a copy of no text at all.
  const preserved = record.preserved || !isBlank(sending);
  if (sending.aside) {
    return {
      ...record,
      preserved,
      retrying: false,
      saved: newest(record.saved, current),
      sending: undefined,
      unconfirmed: unconfirmed && {
        ...unconfirmed,
        waitingSince: unconfirmed.waitingSince ?? unconfirmed.typedAt,
      },
    };
  }
  if (!unconfirmed || sameText(unconfirmed, sending)) {
    return { ...next, preserved };
  }
  if (sameText(unconfirmed, current)) {
    return { ...next, preserved, unconfirmed: undefined };
  }
  return {
    ...next,
    preserved,
    sending: {
      aside: true,
      baseRevision: unconfirmed.baseRevision,
      body: unconfirmed.body,
      keepBoth: true,
      operationId,
      title: unconfirmed.title,
    },
    unconfirmed: undefined,
  };
};

/** `gone`, with a text that was on its way to be preserved and has no way now. */
export const goneAtWork = (record: NoteRecord): NoteRecord | undefined => {
  const { sending } = record;
  return sending?.aside
    ? {
        ...takenIn(record, sending),
        refused: "NotFound",
        saved: undefined,
        sending: undefined,
      }
    : gone(record);
};

/** Whether leaving the page would lose text. A move is no text. */
export const isAtRisk = ({ sending, unconfirmed }: NoteRecord): boolean =>
  sending?.aside === true ||
  (unconfirmed !== undefined &&
    !(unconfirmed.moveOnly || isBlank(unconfirmed)));

/** What is left of an editor once every **Note** is gone from the screen. */
export const leftOf = (record: NoteRecord): NoteText => {
  const { sending, unconfirmed } = record;
  return sending?.aside ? joined(unconfirmed, sending) : textOf(record);
};
