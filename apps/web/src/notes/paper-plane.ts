import { Effect, Schema } from "effect";
import { Component, Mount } from "effect/ui";
import { Html } from "effect/ui/html";
import { Plane } from "#pingo";
import { Keeping } from "./keeping.ts";

const FLIGHT_MILLIS = 420;
const OUT = "cubic-bezier(.23,1,.32,1)";
const IN_OUT = "cubic-bezier(.77,0,.175,1)";
const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Where planes leave from and land. The layout marks both elements. */
const placeOf = (mark: string) => {
  const boxes = Array.from(
    document.querySelectorAll(`[data-plane="${mark}"]`),
    (node) => node.getBoundingClientRect()
  );
  return boxes.find(({ width }) => width > 0);
};

/** Flies once, from the text to "Notas". Values from prototypes/motion.html. */
const Fly = Mount.make("Fly", {}, (across: HTMLElement) =>
  Effect.sync(() => {
    const up = across.firstElementChild;
    const plane = up?.firstElementChild;
    const from = placeOf("from");
    const to = placeOf("to");
    if (!(up && plane && from && to) || calm.matches) {
      return Component.noop;
    }
    const { height, width } = plane.getBoundingClientRect();
    const options = { duration: FLIGHT_MILLIS, fill: "both" as const };
    const move = (axis: string, start: number, end: number) => [
      { transform: `translate${axis}(${start}px)` },
      { transform: `translate${axis}(${end}px)` },
    ];
    across.style.visibility = "visible";
    across.animate(
      move(
        "X",
        from.left + from.width * 0.34,
        to.left + (to.width - width) / 2
      ),
      { ...options, easing: OUT }
    );
    up.animate(
      move("Y", from.top + 42 - height / 2, to.top + (to.height - height) / 2),
      { ...options, easing: IN_OUT }
    );
    plane.animate(
      [
        { opacity: 0, transform: "rotate(16deg) scale(.9)" },
        { offset: 0.2, opacity: 1, transform: "rotate(14deg) scale(1)" },
        { offset: 0.82, opacity: 1, transform: "rotate(-14deg) scale(.85)" },
        { opacity: 0, transform: "rotate(-20deg) scale(.6)" },
      ],
      options
    );
    return Component.noop;
  })
);

/** The plane over the whole screen. It is a picture and never takes a tap. */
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
    return h.div.attr("aria-hidden", "true").children(
      flight > 0 &&
        h.div
          .key(`flight-${flight}`)
          .class("pointer-events-none invisible fixed top-0 left-0 z-10")
          .onMount(Fly())
          .children(h.div(h.div.class("h-7 w-10.5").children(Plane(h))))
    );
  },
});
