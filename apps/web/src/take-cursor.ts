import { Effect } from "effect";
import { Component, Mount } from "effect/ui";

/**
 * Puts the cursor in a field when it appears. `autofocus` only works for the
 * first one of a page.
 */
export const TakeCursor = Mount.make(
  "TakeCursor",
  {},
  (field: HTMLInputElement) =>
    Effect.sync(() => field.focus()).pipe(Effect.as(Component.noop))
);
