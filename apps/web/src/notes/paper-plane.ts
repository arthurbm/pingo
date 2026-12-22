import { Effect, Schema } from "effect";
import { Component, Mount } from "effect/ui";
import { Html } from "effect/ui/html";
import { boxOf, flyPlane, middleOf } from "#flight";
import { Keeping } from "./keeping.ts";

/** Flies once, from the text to "Notas". Values from prototypes/motion.html. */
const Fly = Mount.make("Fly", {}, () =>
  Effect.sync(() => {
    const from = boxOf("from");
    const to = boxOf("to");
    if (from && to) {
      flyPlane(
        { x: from.left + from.width * 0.34 + 21, y: from.top + 42 },
        middleOf(to),
        "kept"
      );
    }
    return Component.noop;
  })
);

/** The plane that takes a **Note** to "Notas". */
export const PaperPlane = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "PaperPlane",
  reads: { keeping: Keeping },
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    const { flight } = h.reads.keeping;
    return h.div
      .attr("hidden", "")
      .children(flight > 0 && h.div.key(`flight-${flight}`).onMount(Fly()));
  },
});
