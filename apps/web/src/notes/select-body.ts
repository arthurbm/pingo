import { Effect } from "effect";
import { Command } from "effect/ui";

/**
 * Selects the whole text that is being written, to copy it by hand. The editor
 * before this one can still be there, out of sight.
 */
export const SelectBody = Command.make("SelectBody", {}, () =>
  Effect.sync(() => {
    const field = Array.from(
      document.querySelectorAll<HTMLTextAreaElement>("textarea[name=body]")
    ).find((each) => each.checkVisibility({ visibilityProperty: true }));
    field?.focus({ preventScroll: true });
    field?.select();
  })
);
