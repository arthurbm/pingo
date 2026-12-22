import type { Collection } from "@pingo/domain";
import { Context, Effect, Layer } from "effect";
import { Browsers } from "./browsers.ts";
import { Collections } from "./collections.ts";
import { Grants } from "./grants.ts";
import { LiveSockets } from "./live-sockets.ts";
import { Notes } from "./notes.ts";
import type { Session } from "./session.ts";

/**
 * What must happen at a certain time although nobody asks: showing a **Note**
 * whose hold ended, erasing one that spent its time in **Trash**, and ending the
 * connections of an expired login or grant. An object has a single alarm, so it
 * is set for the earliest of them and set again after it rings.
 *
 * An alarm can be late. Nothing depends on it for permission: whoever reads or
 * decides compares the time as well.
 */
export class Deadlines extends Context.Service<
  Deadlines,
  {
    /** Sets the alarm. For whoever just created a deadline. */
    readonly schedule: Effect.Effect<void>;
    /** The alarm rang. Repeating it, or an early one, changes nothing. */
    readonly settle: Effect.Effect<void>;
  }
>()("pingo/Deadlines") {
  static readonly layer = (state: DurableObjectState) =>
    Layer.effect(
      Deadlines,
      Effect.gen(function* () {
        const collections = yield* Collections;
        const grants = yield* Grants;
        const live = yield* LiveSockets;
        const notes = yield* Notes;

        const schedule = Effect.gen(function* () {
          const deadlines = [
            yield* Effect.orDie(grants.nextExpiry),
            yield* live.nextExpiry,
            yield* Effect.orDie(notes.nextErasure),
            yield* Effect.orDie(notes.nextReveal),
          ].filter((moment) => moment !== undefined);
          const alarm = yield* Effect.promise(() => state.storage.getAlarm());
          const next = Math.min(...deadlines);
          // One that rings too early only sets the next, so it can stay.
          if (Number.isFinite(next) && (alarm === null || next < alarm)) {
            yield* Effect.promise(() => state.storage.setAlarm(next));
          }
        });

        return {
          schedule,
          settle: Effect.gen(function* () {
            yield* live.closeExpired;
            const over = yield* Effect.orDie(grants.expired);
            if (over.length > 0) {
              yield* live.close(over);
              yield* announceCollections();
            }
            for (const kept of yield* Effect.orDie(notes.takeRevealed)) {
              yield* live.broadcast((access) =>
                access.waitedFor(kept)
                  ? { _tag: "NoteWritten", note: kept.note }
                  : undefined
              );
            }
            yield* announceErased(yield* Effect.orDie(notes.eraseExpired));
            yield* schedule;
          }).pipe(
            Effect.provideService(Collections, collections),
            Effect.provideService(LiveSockets, live)
          ),
        };
      })
    );
}

/**
 * Tells every personal browser which **Notes** do not exist any more. No other
 * one could see them in **Trash**.
 */
export const announceErased = Effect.fnUntraced(function* (
  ids: readonly string[]
) {
  const live = yield* LiveSockets;
  for (const id of ids) {
    yield* live.broadcast(({ personal }) =>
      personal ? { _tag: "NoteRemoved", id } : undefined
    );
  }
});

/** Tells every personal browser who arrived since it last looked. */
export const announceArrivals = Effect.gen(function* () {
  const browsers = yield* Browsers;
  const live = yield* LiveSockets;
  const arrivals = yield* browsers.arrivals;
  yield* live.broadcast(({ personal }, session) =>
    personal
      ? { _tag: "ArrivalsChanged", arrivals: arrivals(session) }
      : undefined
  );
});

/**
 * Tells every personal browser which **Collections** there are now and who sees
 * them. A **Restricted Session** only hears of it if `concerns` says that it
 * sees something else now. Even an event that repeats what it knows would show
 * that the owner did something.
 */
export const announceCollections = Effect.fnUntraced(function* (
  concerns: (seen: readonly Collection[], session: Session) => boolean = () =>
    false,
  /** The one that was just deleted. */
  removed?: string
) {
  const live = yield* LiveSockets;
  const collections = yield* Collections;
  const seenBy = yield* Effect.orDie(collections.seenBy);
  yield* live.broadcast((access, session) => {
    const event = {
      _tag: "CollectionsChanged",
      collections: seenBy(access),
    } as const;
    if (access.personal) {
      return removed === undefined ? event : { ...event, removed };
    }
    return concerns(event.collections, session) ? event : undefined;
  });
});
