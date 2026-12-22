import { Schema } from "effect";
import { Command } from "effect/ui";
import { whenDrawn } from "#when-drawn";

/** Puts the cursor in the opened **Note**, to scroll or read it by keyboard. */
export const FocusReader = Command.make(
  "FocusReader",
  { args: { id: Schema.String } },
  ({ id }) =>
    whenDrawn(`[data-scroller="${CSS.escape(id)}"]`, (reader) =>
      reader.focus({ preventScroll: true })
    )
);
