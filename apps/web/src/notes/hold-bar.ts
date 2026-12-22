import { HOLD_MILLIS } from "@pingo/domain";
import { Clock, Effect, Schema } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { LAST_CALL_MILLIS } from "./hold-left.ts";

const WHOLE_MILLIS = HOLD_MILLIS - LAST_CALL_MILLIS;

/** Empties in the time that is left, which may be less than all of it. */
const Empties = Mount.make(
  "HoldEmpties",
  { args: { until: Schema.Number } },
  (node: HTMLElement, { until }) =>
    Effect.map(Clock.currentTimeMillis, (now) => {
      const left = Math.max(0, until - LAST_CALL_MILLIS - now);
      node.animate(
        [
          { transform: `scaleX(${Math.min(1, left / WHOLE_MILLIS)})` },
          { transform: "scaleX(0)" },
        ],
        // The one movement that shows time itself, so it has no curve.
        { duration: left, easing: "linear", fill: "forwards" }
      );
      return Component.noop;
    })
);

/**
 * How long **Undo** still works, as a thin line that empties. The words beside
 * it count the seconds, so with reduced motion they are enough.
 */
export const HoldBar = <M>(h: Html.H<M>, until: number) =>
  h.div
    .attr("aria-hidden", "true")
    .class(
      "absolute inset-x-1 bottom-0 h-0.5 overflow-hidden rounded-full bg-line motion-reduce:hidden"
    )
    .children(
      h.div
        .key(String(until))
        .class("h-full origin-left bg-accent")
        .onMount(Empties({ until }))
    );
