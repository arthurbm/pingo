import { Effect, Schema } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { curveOf, millisOf } from "#motion";
import { sheets } from "#pingo";
import { text } from "#text";
import { MovingPingo } from "./face.ts";
import { pingo } from "./pingo.ts";

const args = { part: Schema.String };

/** The paper plane, which goes wherever the Pingo of its place flies. */
const Flies = Mount.make(
  "PingoFlies",
  { args },
  (node: HTMLElement, { part }) =>
    Effect.acquireRelease(
      Effect.sync(() =>
        pingo.fly(node, part, {
          home: () => ({ duration: millisOf("move"), easing: curveOf("out") }),
          join: () => curveOf("in-out"),
        })
      ),
      (stop) => Effect.sync(stop)
    ).pipe(Effect.as(Component.noop))
);

const AsksForFlight = Mount.make(
  "PingoAsksForFlight",
  { args },
  (node: HTMLElement, { part }) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const ask = () => pingo.play(part, "flight");
        node.addEventListener("click", ask);
        return ask;
      }),
      (ask) => Effect.sync(() => node.removeEventListener("click", ask))
    ).pipe(Effect.as(Component.noop))
);

/**
 * Pingo on a paper plane, for a place with nothing in it. He idles, and a tap
 * takes him around once.
 */
export const PingoFlight = <M>(
  h: Html.H<M>,
  gradientId: string,
  { part = "scene", shown }: { readonly part?: string; readonly shown: boolean }
) => {
  const star = (x: number, y: number, scale: number) =>
    h.path.attrs({
      d: "M0-8Q1-1 6 0Q1 1 0 8Q-1 1-6 0Q-1-1 0-8",
      fill: "var(--drop-glint)",
      transform: `translate(${x} ${y}) scale(${scale})`,
    });
  const cloud = (x: number, y: number, scale: number) =>
    h.path.attrs({
      d: "M0 0Q1-9 12-9C16-29 46-28 49-11Q63-15 67 0Z",
      fill: "color-mix(in srgb, var(--drop) 17%, var(--bg))",
      transform: `translate(${x} ${y}) scale(${scale})`,
    });
  return h.div
    .attr("data-pingo-scene", part)
    .class("relative aspect-[336/182] w-full")
    .children(
      h.svg
        .attr("aria-hidden", "true")
        .class("absolute inset-0 size-full")
        .attr("viewBox", "0 0 336 182")
        .children(
          star(82, 66, 0.68),
          star(176, 40, 1),
          star(293, 126, 0.76),
          star(45, 114, 0.46),
          cloud(35, 94, 0.67),
          cloud(255, 164, 0.85),
          h.path.attrs({
            d: "M-7 161C40 171 140 135 113 107 86 79 65 183 165 132Q182 123 195 109",
            fill: "none",
            opacity: "0.85",
            stroke: "color-mix(in srgb, var(--drop) 80%, var(--bg))",
            "stroke-dasharray": "4 7",
            "stroke-linecap": "round",
            "stroke-width": "1.8",
          })
        ),
      h.div
        .attr("aria-hidden", "true")
        .class("absolute inset-0 origin-[70%_53%]")
        .onMount(Flies({ part }))
        .children(
          h.div
            .class("-rotate-10 absolute top-[13%] left-[56.7%] w-[21%]")
            .children(
              MovingPingo(h, gradientId, {
                follows: true,
                idles: "first",
                part,
                shown,
              })
            ),
          h.svg
            .class("absolute inset-0 size-full")
            .attr("viewBox", "0 0 336 182")
            .children(
              ...sheets(h),
              h.path.attrs({
                d: "M174 99 310 57 229 117",
                fill: "none",
                stroke: "var(--drop-shine)",
                "stroke-linejoin": "round",
                "stroke-width": "1.35",
              })
            )
        ),
      // It stays where he was, so a second tap does not have to catch him.
      h.button
        .attrs({ "aria-label": text.flyPingo, type: "button" })
        .class(
          "pointer-events-auto absolute top-[13%] left-1/2 h-[70%] w-[44%] rounded-2xl active:scale-100 motion-reduce:hidden"
        )
        // Leaves the cursor in the text.
        .on("pointerdown", () => undefined, { preventDefault: "always" })
        .onMount(AsksForFlight({ part }))
    );
};
