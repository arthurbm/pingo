import { Effect } from "effect";
import { Component, Mount } from "effect/ui";
import { flyPlane, middleOf } from "#flight";

/** Sends a plane from this element out by the top of the page, once. */
export const LeavesByTop = Mount.make("LeavesByTop", {}, (node: HTMLElement) =>
  Effect.sync(() => {
    const from = middleOf(node.getBoundingClientRect());
    flyPlane(from, { x: from.x + 120, y: -60 }, "leaves");
    return Component.noop;
  })
);
