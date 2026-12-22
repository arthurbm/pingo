import type { Html } from "effect/ui/html";

/**
 * Pingo at rest: the still frame of face B in prototypes/pingo-motion.js. Every
 * color is a `--drop-*` variable of the theme. `gradientId` must be unique on
 * the page, so take it from `h.id`.
 */
export const PingoFace = <M>(h: Html.H<M>, gradientId: string) => {
  const eye = (x: number) =>
    h.g(
      h.ellipse.attrs({
        cx: String(x * 1.577),
        cy: "8.5",
        fill: "var(--drop-blush)",
        rx: "5.2",
        ry: "2.55",
      }),
      h.path.attrs({
        d: `M${x} -4.2V2.4`,
        stroke: "var(--drop-ink)",
        "stroke-linecap": "round",
        "stroke-width": "7.6",
      }),
      h.circle.attrs({
        cx: String(x - 0.55),
        cy: "-3.85",
        fill: "var(--drop-gleam)",
        r: "1.7",
      })
    );
  return h.svg.attrs({ "aria-hidden": "true", viewBox: "6 3 88 92" }).children(
    h.defs(
      h.linearGradient
        .attrs({ id: gradientId, x1: "0", x2: "0", y1: "0.14", y2: "1" })
        .children(
          h.stop.attrs({ offset: "0", "stop-color": "var(--drop-top)" }),
          h.stop.attrs({ offset: "0.72", "stop-color": "var(--drop)" }),
          h.stop.attrs({ offset: "1", "stop-color": "var(--drop-shade)" })
        )
    ),
    h.path.attrs({
      d: "M54 8C56 24 89 32 89 57C89 79 72 92 50 92C27 92 11 78 11 57C11 35 34 25 48 9C50 7 52 7 54 8Z",
      fill: `url(#${gradientId})`,
    }),
    h.path.attrs({
      d: "M24 43Q26 39 31 35",
      fill: "none",
      stroke: "var(--drop-shine)",
      "stroke-linecap": "round",
      "stroke-width": "3.6",
    }),
    h.g.attr("transform", "translate(49.13 52.25)").children(
      eye(-13),
      eye(13),
      h.path.attrs({
        d: "M-4.85 10.8C-2.62 15.7 2.62 15.7 4.85 10.8C2.62 15.7 -2.62 15.7 -4.85 10.8Z",
        fill: "var(--drop-ink)",
        stroke: "var(--drop-ink)",
        "stroke-linejoin": "round",
        "stroke-width": "3.25",
      })
    )
  );
};

const sheets = <M>(h: Html.H<M>) => {
  const sheet = (d: string, fill: string) => h.path.attrs({ d, fill });
  return [
    sheet("M174 99 310 57 256 146 225 116Z", "var(--drop-top)"),
    sheet("M215 112 217 141 240 125 310 57Z", "var(--drop-edge)"),
    sheet("M310 57 215 112 217 141 229 117Z", "var(--drop-gleam)"),
    sheet("M310 57 256 146 229 117Z", "var(--drop-shade)"),
  ];
};

/** The paper plane alone. */
export const Plane = <M>(h: Html.H<M>) =>
  h.svg
    .class("size-full")
    .attrs({ "aria-hidden": "true", viewBox: "174 57 136 89" })
    .children(...sheets(h));

/** Pingo on a paper plane, for an editor with nothing in it. */
export const PingoFlight = <M>(h: Html.H<M>, gradientId: string) => {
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
    .attr("aria-hidden", "true")
    .class("relative aspect-[336/182] w-full")
    .children(
      h.svg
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
        .class("-rotate-10 absolute top-[13%] left-[56.7%] w-[21%]")
        .children(PingoFace(h, gradientId)),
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
    );
};
