import type { Collection, LifecycleState } from "@pingo/domain";
import { isTrashed, lifecycleOf, Unapproved } from "@pingo/domain";
import { Clock, Context, Effect, Layer } from "effect";
import { Browsers } from "./browsers.ts";
import type { Grant } from "./grants.ts";
import { Grants } from "./grants.ts";
import type { KeptNote } from "./hold.ts";
import { isRunning } from "./hold.ts";
import type { Session } from "./session.ts";
import { isRestricted } from "./session.ts";

/** What one **Session** may do with **Notes**. */
export interface NoteAccess {
  /** A **Collection** as it may be told, or nothing if it may not be known. */
  readonly collection: (collection: Collection) => Collection | undefined;
  /**
   * Whether it may put a **Note** in this **Collection**, or change one there.
   * `null` is the **Inbox**.
   */
  readonly mayKeepIn: (collection: string | null) => boolean;
  /**
   * Whether it may change the **Labels** of a **Note**. They never change who
   * sees it. The names it did not see before are new to it, see `makeLabels`.
   */
  readonly mayLabel: (kept: KeptNote) => boolean;
  /**
   * Whether it may move a **Note** to the archive or **Trash**, or back. The
   * archive changes nothing about who sees it, so whoever does may use it both
   * ways. Only a personal browser takes one out of **Trash**.
   */
  readonly mayMoveTo: (kept: KeptNote, state: LifecycleState) => boolean;
  /**
   * Among its **Notes**, archived ones too. Nobody finds one that is in
   * **Trash** there. What a **Restricted Session** may not read, it may not
   * change either.
   */
  readonly mayRead: (kept: KeptNote) => boolean;
  /**
   * Whether it is a trusted personal browser, which may keep notes offline,
   * manage **Collections** and **Labels**, pin **Notes**, see and empty
   * **Trash**, take a **Note** out of it, and decide about other browsers.
   */
  readonly personal: boolean;
  /** Whose access this is. */
  readonly session: Session;
  /**
   * Whether it sees a **Note** only since the hold ended. Whoever saw it all
   * along must not learn that there was one.
   */
  readonly waitedFor: (kept: KeptNote) => boolean;
}

const isKept = ({ note }: KeptNote) => !isTrashed(note);

const everything = (session: Session): NoteAccess => ({
  collection: (collection) => collection,
  mayKeepIn: () => true,
  mayLabel: isKept,
  mayMoveTo: () => true,
  mayRead: isKept,
  personal: true,
  session,
  waitedFor: () => false,
});

/**
 * Whether a **Restricted Session** with this grant sees a **Note** now. Every
 * note that reaches a work browser passed here, the first time and each time
 * after.
 *
 * A hold keeps back a note that just got to its **Collection**. Only the time
 * ends it, so a late alarm or an evicted object changes nothing. It does not
 * take the note from a session that saw it all along: one that had its grant
 * before the hold, for every place the note has been in since.
 */
const isShared = (
  { collections, grantedAt }: Grant,
  kept: KeptNote,
  now: number
): boolean => {
  const { hold, note } = kept;
  const sees = (collection: string | null) =>
    collection !== null && collections.includes(collection);
  return (
    isKept(kept) &&
    sees(note.collection) &&
    (!isRunning(hold, now) || (grantedAt < hold.since && hold.from.every(sees)))
  );
};

const only = (grant: Grant, now: number): NoteAccess => ({
  // Which other browsers see it is for the owner to know.
  collection: ({ seenBy: _, ...collection }) =>
    grant.collections.includes(collection.id)
      ? { ...collection, sharedUntil: grant.expiresAt }
      : undefined,
  mayKeepIn: (collection) =>
    collection !== null && grant.collections.includes(collection),
  mayLabel: (kept) => isShared(grant, kept, now),
  mayMoveTo: (kept, state) =>
    isShared(grant, kept, now) &&
    (state !== "active" || lifecycleOf(kept.note) === "archived"),
  mayRead: (kept) => isShared(grant, kept, now),
  personal: false,
  session: grant.session,
  waitedFor: (kept) =>
    kept.hold !== undefined &&
    isShared(grant, kept, now) &&
    !isShared(grant, kept, kept.hold.until - 1),
});

/**
 * The one place that decides what a **Session** may read and write. Every
 * snapshot, write and broadcast asks again, so a changed permission applies to
 * the next message of a connection that is already open.
 *
 * To audit the boundary, read this file and `personalAccess` in
 * current-session.ts, then see that `Notes`, `Collections`
 * and `LiveSockets.broadcast` give out nothing without a `NoteAccess`.
 */
export class Access extends Context.Service<
  Access,
  {
    readonly of: (session: Session) => Effect.Effect<NoteAccess, Unapproved>;
  }
>()("pingo/Access") {
  /**
   * A trusted browser sees everything, a **Restricted Session** what its grant
   * names until it expires, and any other nothing at all.
   */
  static readonly layer = Layer.effect(
    Access,
    Effect.gen(function* () {
      const browsers = yield* Browsers;
      const grants = yield* Grants;
      return {
        of: Effect.fn("Access.of")(function* (session) {
          if (isRestricted(session)) {
            const grant = yield* Effect.orDie(grants.of(session));
            return grant
              ? only(grant, yield* Clock.currentTimeMillis)
              : yield* new Unapproved();
          }
          return (yield* browsers.isTrusted(session))
            ? everything(session)
            : yield* new Unapproved();
        }),
      };
    })
  );
}
