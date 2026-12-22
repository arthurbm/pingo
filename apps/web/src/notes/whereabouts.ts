import { Clock, Context, Effect, Layer, Queue, Stream } from "effect";
import { ThisBrowser } from "#this-browser";
import type { Caret, LastPlace, Return, Situation } from "./last-place.ts";
import { returnTo, situation } from "./last-place.ts";
import { NoteStore } from "./note-store.ts";
import { isVisibleAtWork, NoteSync } from "./note-sync.ts";

/**
 * Follows which **Note** is open and where its caret is, and keeps both on the
 * device, so closing the app costs nothing.
 */
export class Whereabouts extends Context.Service<
  Whereabouts,
  {
    /** Where the caret was in this **Note**, if it is the last one open. */
    readonly caretOf: (id: string) => Caret | undefined;
    /** The person goes on with the **Note** that is paused. */
    readonly goOn: () => void;
    /**
     * Whether the person came back to this **Note**, visible at work, and did
     * not choose yet to go on. Nothing may change it until then.
     */
    readonly isPaused: (id: string) => boolean;
    readonly moveCaret: (id: string, caret: Caret) => void;
    /** Hears each return to the front, with what the person should find. */
    readonly onReturn: (hear: (what: Return) => void) => () => void;
    /** Hears each `goOn`, inside the click that asked for it. */
    readonly onGoOn: (hear: () => void) => () => void;
    /** `isPaused` now and whenever it changes. */
    readonly pausedChanges: (id: () => string) => Stream.Stream<boolean>;
    readonly visit: (place: Pick<LastPlace, "id" | "kind">) => void;
    /**
     * The person changed the text or its destination, so they are no longer
     * coming back to it.
     */
    readonly wrote: () => void;
  }
>()("pingo/Whereabouts") {
  static readonly layer = Layer.effect(
    Whereabouts,
    Effect.gen(function* () {
      const { personal } = yield* ThisBrowser;
      const store = yield* NoteStore;
      const sync = yield* NoteSync;
      const clock = yield* Clock.Clock;
      const now = () => clock.currentTimeMillisUnsafe();
      let { place } = store.opened;
      const listeners = new Set<(what: Return) => void>();
      const goingOn = new Set<() => void>();
      const watchers = new Set<() => void>();
      /**
       * The last return, until the person writes, chooses or goes elsewhere.
       * Opening the app is one too. Kept even when there is nothing to ask,
       * because the news that the note is visible may arrive later.
       */
      let back:
        | { readonly place: LastPlace; readonly when: Situation }
        | undefined;
      let opening = true;

      const cameBack = (next: typeof back) => {
        if (back !== next) {
          back = next;
          for (const watcher of watchers) {
            watcher();
          }
        }
      };
      const whatNow = ({ place: left, when }: NonNullable<typeof back>) =>
        returnTo(
          left,
          when,
          // At work nothing private can be on its way there by mistake.
          personal &&
            isVisibleAtWork(
              sync.current(),
              sync.get(left.id)?.collection ?? null
            )
        );
      const isPaused = (id: string) =>
        back?.place.id === id && whatNow(back) === "ask";

      const keep = (next: LastPlace) => {
        place = next;
        store.keepPlace(next);
      };

      yield* Effect.acquireRelease(
        Effect.sync(() =>
          sync.onSplit(({ copy, of }) => {
            // Whoever was writing goes on in the copy, at the same caret.
            if (place?.id === of && place.kind !== "read") {
              sync.keepOpen(copy);
              keep({ ...place, id: copy });
            }
          })
        ),
        (stop) => Effect.sync(stop)
      );

      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const onVisibility = () => {
            if (!place) {
              return;
            }
            if (document.visibilityState === "hidden") {
              keep({ ...place, seenAt: now() });
              store.flush();
              return;
            }
            const returned = { place, when: situation(now()) };
            cameBack(returned);
            const what = whatNow(returned);
            for (const hear of listeners) {
              hear(what);
            }
          };
          document.addEventListener("visibilitychange", onVisibility);
          return onVisibility;
        }),
        (onVisibility) =>
          Effect.sync(() =>
            document.removeEventListener("visibilitychange", onVisibility)
          )
      );

      return {
        caretOf: (id) => (place?.id === id ? place.caret : undefined),
        goOn: () => {
          cameBack(undefined);
          for (const hear of goingOn) {
            hear();
          }
        },
        isPaused,
        moveCaret: (id, caret) => {
          if (place?.id === id) {
            keep({ ...place, caret, seenAt: now() });
          }
        },
        onGoOn: (hear) => {
          goingOn.add(hear);
          return () => goingOn.delete(hear);
        },
        onReturn: (hear) => {
          listeners.add(hear);
          return () => listeners.delete(hear);
        },
        pausedChanges: (id) =>
          Stream.callback<void>(
            (queue) =>
              Effect.acquireRelease(
                Effect.sync(() => {
                  const watcher = () => Queue.offerUnsafe(queue, undefined);
                  watchers.add(watcher);
                  return watcher;
                }),
                (watcher) => Effect.sync(() => watchers.delete(watcher))
              ),
            { bufferSize: 1, strategy: "sliding" }
          ).pipe(
            Stream.merge(sync.changes),
            Stream.map(() => isPaused(id())),
            Stream.changes
          ),
        visit: ({ id, kind }) => {
          const caret = place?.id === id ? place.caret : undefined;
          const next = { caret, id, kind, seenAt: now() };
          if (opening) {
            opening = false;
            cameBack({ place: next, when: situation(now()) });
          } else if (back?.place.id !== id || back.place.kind !== kind) {
            cameBack(undefined);
          }
          sync.keepOpen(id);
          keep(next);
        },
        wrote: () => cameBack(undefined),
      };
    })
  );
}
