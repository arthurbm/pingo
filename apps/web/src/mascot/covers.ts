import { Effect } from "effect";
import { Component, Mount } from "effect/ui";
import { pingo } from "./pingo.ts";

/**
 * Put it on an empty element inside a dialog. Every Pingo behind the dialog
 * holds still for as long as it is there.
 */
export const CoversPingo = Mount.make("CoversPingo", {}, (node: Element) =>
  Effect.acquireRelease(
    Effect.sync(() =>
      pingo.cover(node.closest("[role=dialog], [role=alertdialog]") ?? node)
    ),
    (uncover) => Effect.sync(uncover)
  ).pipe(Effect.as(Component.noop))
);
