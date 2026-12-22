import type { Collection, Note } from "@pingo/domain";
import { Unapproved } from "@pingo/domain";
import { Context, Effect, Layer } from "effect";
import { Browsers } from "./browsers.ts";
import type { Grant } from "./grants.ts";
import { Grants } from "./grants.ts";
import { isRestricted } from "./session.ts";

/** What one **Session** may do with **Notes**. */
export interface NoteAccess {
  /** A **Collection** as it may be told, or nothing if it may not be known. */
  readonly collection: (collection: Collection) => Collection | undefined;
  readonly mayRead: (note: Note) => boolean;
  /** `undefined` asks about creating one. */
  readonly mayWrite: (saved: Note | undefined) => boolean;
  /**
   * Whether it is a trusted personal browser, which may keep notes offline,
   * manage **Collections** and decide about other browsers.
   */
  readonly personal: boolean;
}

const everything: NoteAccess = {
  collection: (collection) => collection,
  mayRead: () => true,
  mayWrite: () => true,
  personal: true,
};

/**
 * Whether a **Restricted Session** with this grant sees a **Note**. Every note
 * that reaches a work browser passed here, the first time and each time after,
 * so this is where a pause before the first exposure belongs.
 */
const isShared = (grant: Grant, { collection }: Note): boolean =>
  collection !== null && grant.collections.includes(collection);

const only = (grant: Grant): NoteAccess => ({
  collection: (collection) =>
    grant.collections.includes(collection.id)
      ? { ...collection, sharedUntil: grant.expiresAt }
      : undefined,
  mayRead: (note) => isShared(grant, note),
  mayWrite: () => false,
  personal: false,
});

/**
 * The one place that decides what a **Session** may read and write. Every
 * snapshot, write and broadcast asks again, so a changed permission applies to
 * the next message of a connection that is already open.
 *
 * To audit the boundary, read this file, then see that `Notes`, `Collections`
 * and `LiveSockets.broadcast` give out nothing without a `NoteAccess`.
 */
export class Access extends Context.Service<
  Access,
  {
    readonly of: (session: string) => Effect.Effect<NoteAccess, Unapproved>;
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
            return grant ? only(grant) : yield* new Unapproved();
          }
          return (yield* browsers.isTrusted(session))
            ? everything
            : yield* new Unapproved();
        }),
      };
    })
  );
}
