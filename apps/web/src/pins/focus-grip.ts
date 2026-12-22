import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

/** More frames than the page takes to draw the new order. */
const FRAMES = 20;

/**
 * Keeps the cursor on the grip of a pinned **Note** that just moved. The card can
 * be another element in its new row, and then the one that had it is gone.
 */
export const FocusGrip = Command.make(
  "FocusGrip",
  { args: { id: Schema.String }, mode: "switch" },
  ({ id }) =>
    Effect.gen(function* () {
      for (let frame = 0; frame < FRAMES; frame += 1) {
        yield* Effect.callback<void>((resume) => {
          const next = requestAnimationFrame(() => resume(Effect.void));
          return Effect.sync(() => cancelAnimationFrame(next));
        });
        if (document.activeElement === document.body) {
          document
            .querySelector<HTMLElement>(
              `[data-sortable-item="${CSS.escape(id)}"] [data-sortable-handle]`
            )
            ?.focus({ preventScroll: true });
        }
      }
    })
);
