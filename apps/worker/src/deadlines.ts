import { Context, Effect, Layer } from "effect";
import { AccessRequests } from "./access-requests.ts";
import { Collections } from "./collections.ts";
import { Grants } from "./grants.ts";
import { LiveSockets } from "./live-sockets.ts";
import { Notes } from "./notes.ts";

/**
 * What must happen at a certain time although nobody asks: telling open
 * browsers that a request expired, showing a **Note** whose hold ended and
 * ending the connections of an expired login or grant. An object has a single
 * alarm, so it is set for the earliest of them and set again after it rings.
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
        const requests = yield* AccessRequests;

        const schedule = Effect.gen(function* () {
          const deadlines = [
            yield* requests.nextExpiry,
            yield* Effect.orDie(grants.nextExpiry),
            yield* live.nextExpiry,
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
            const expired = yield* requests.expired;
            if (expired.length > 0) {
              yield* live.close(expired);
              yield* announceRequests;
            }
            const over = yield* Effect.orDie(grants.expired);
            if (over.length > 0) {
              yield* live.close(over);
              yield* announceCollections;
            }
            for (const kept of yield* Effect.orDie(notes.takeRevealed)) {
              yield* live.broadcast((access) =>
                access.waitedFor(kept)
                  ? { _tag: "NoteWritten", note: kept.note }
                  : undefined
              );
            }
            yield* schedule;
          }).pipe(
            Effect.provideService(Collections, collections),
            Effect.provideService(LiveSockets, live),
            Effect.provideService(AccessRequests, requests)
          ),
        };
      })
    );
}

/** Tells every trusted browser which requests await a decision now. */
export const announceRequests = Effect.gen(function* () {
  const live = yield* LiveSockets;
  const requests = yield* AccessRequests;
  const pending = yield* requests.pending;
  yield* live.broadcast(({ personal }) =>
    personal ? { _tag: "RequestsChanged", requests: pending } : undefined
  );
});

/**
 * Tells every trusted browser which **Collections** there are now and who sees
 * them. A **Restricted Session** is told nothing, because what it may know of
 * them only changes together with its access, which closes its connection. Even
 * an event that repeats what it knows would show that the owner did something.
 */
export const announceCollections = Effect.gen(function* () {
  const live = yield* LiveSockets;
  const collections = yield* Collections;
  const seenBy = yield* Effect.orDie(collections.seenBy);
  yield* live.broadcast((access) =>
    access.personal
      ? { _tag: "CollectionsChanged", collections: seenBy(access) }
      : undefined
  );
});
