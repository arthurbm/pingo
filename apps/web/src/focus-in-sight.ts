import { Effect } from "effect";
import { Component, Mount } from "effect/ui";

/**
 * Put it on an empty element inside a dialog that scrolls. Tab goes round in a
 * dialog without scrolling, so what gets the cursor could be out of sight.
 */
export const KeepsFocusInSight = Mount.make(
  "KeepsFocusInSight",
  {},
  (node: Element) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const dialog = node.closest("[role=dialog], [role=alertdialog]");
        const follow = ({ target }: Event) => {
          if (target instanceof Element && target !== dialog) {
            target.scrollIntoView({ block: "nearest" });
          }
        };
        dialog?.addEventListener("focusin", follow);
        return () => dialog?.removeEventListener("focusin", follow);
      }),
      (stop) => Effect.sync(stop)
    ).pipe(Effect.as(Component.noop))
);
