import { Context, Effect, Layer } from "effect";
import type { SqlError } from "effect/sql";
import { SqlClient } from "effect/sql";
import { Access } from "./access.ts";
import { Browsers } from "./browsers.ts";
import { Collections } from "./collections.ts";
import { Notes } from "./notes.ts";
import type { Session } from "./session.ts";

/** What work browsers lost with a **Collection**. */
export interface Removal {
  /** Those that saw nothing else. Their access is over. */
  readonly ended: readonly Session[];
  /**
   * Those that go on with their other **Collections**, and the **Notes** each
   * one does not see any more. One that it was not shown yet is not among them.
   */
  readonly narrowed: ReadonlyMap<Session, readonly string[]>;
}

/**
 * Deletes a **Collection** with every access through it. It happens as a whole
 * or not at all, so at no moment does a work browser see the notes of one that
 * is gone, or lose one that stays.
 */
export class CollectionRemoval extends Context.Service<
  CollectionRemoval,
  {
    /** `undefined` if there is none, as after a retry. */
    readonly remove: (
      id: string
    ) => Effect.Effect<Removal | undefined, SqlError.SqlError>;
  }
>()("pingo/CollectionRemoval") {
  static readonly layer = Layer.effect(
    CollectionRemoval,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const access = yield* Access;
      const browsers = yield* Browsers;
      const collections = yield* Collections;
      const notes = yield* Notes;

      /** The IDs of what a **Session** sees now, archived ones too. */
      const seenBy = (session: Session) =>
        access.of(session).pipe(
          Effect.flatMap(notes.list),
          Effect.map(({ archive, notes: listed }) =>
            [...listed, ...archive].map(({ id }) => id)
          ),
          Effect.catchTag("Unapproved", () => Effect.succeed([]))
        );

      return {
        remove: Effect.fn("CollectionRemoval.remove")(function* (id) {
          if (!(yield* collections.exist([id]))) {
            return;
          }
          const before = new Map<Session, readonly string[]>();
          for (const session of yield* browsers.seeing(id)) {
            before.set(session, yield* seenBy(session));
          }
          yield* notes.detach(id);
          const ended = yield* browsers.withdraw(id);
          yield* collections.remove(id);

          const narrowed = new Map<Session, readonly string[]>();
          for (const [session, saw] of before) {
            if (!ended.includes(session)) {
              const sees = new Set(yield* seenBy(session));
              narrowed.set(
                session,
                saw.filter((note) => !sees.has(note))
              );
            }
          }
          return { ended, narrowed };
        }, sql.withTransaction),
      };
    })
  );
}
