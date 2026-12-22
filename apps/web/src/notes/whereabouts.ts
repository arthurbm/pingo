import { Context, Effect, Layer } from "effect";
import type { Caret, LastPlace, Return } from "./last-place.ts";
import { returnTo, situation } from "./last-place.ts";
import { NoteStore } from "./note-store.ts";
import { NoteSync } from "./note-sync.ts";

/**
 * Follows which **Note** is open and where its caret is, and keeps both on the
 * device, so closing the app costs nothing.
 */
export class Whereabouts extends Context.Service<
  Whereabouts,
  {
    /** Where the caret was in this **Note**, if it is the last one open. */
    readonly caretOf: (id: string) => Caret | undefined;
    readonly moveCaret: (id: string, caret: Caret) => void;
    /** Hears each return to the front, with what the person should find. */
    readonly onReturn: (hear: (what: Return) => void) => () => void;
    readonly visit: (place: Pick<LastPlace, "id" | "kind">) => void;
  }
>()("pingo/Whereabouts") {
  static readonly layer = Layer.effect(
    Whereabouts,
    Effect.gen(function* () {
      const store = yield* NoteStore;
      const sync = yield* NoteSync;
      let { place } = store.opened;
      const listeners = new Set<(what: Return) => void>();

      const keep = (next: LastPlace) => {
        place = next;
        store.keepPlace(next);
      };

      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const onVisibility = () => {
            if (!place) {
              return;
            }
            if (document.visibilityState === "hidden") {
              keep({ ...place, seenAt: Date.now() });
              store.flush();
              return;
            }
            const what = returnTo(place, situation());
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
        moveCaret: (id, caret) => {
          if (place?.id === id) {
            keep({ ...place, caret, seenAt: Date.now() });
          }
        },
        onReturn: (hear) => {
          listeners.add(hear);
          return () => listeners.delete(hear);
        },
        visit: ({ id, kind }) => {
          const caret = place?.id === id ? place.caret : undefined;
          sync.keepOpen(id);
          keep({ caret, id, kind, seenAt: Date.now() });
        },
      };
    })
  );
}
