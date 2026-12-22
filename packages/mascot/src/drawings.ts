import { toneOf } from "./tones.ts";

type Tag =
  | "circle"
  | "defs"
  | "ellipse"
  | "g"
  | "linearGradient"
  | "path"
  | "stop"
  | "svg";

/** A drawing as plain data, so any way of making a page can draw it. */
export interface Drawing {
  readonly attrs: Readonly<Record<string, string>>;
  readonly children: readonly Drawing[];
  readonly tag: Tag;
}

const shape = (
  tag: Tag,
  attrs: Drawing["attrs"],
  ...children: readonly Drawing[]
): Drawing => ({ attrs, children, tag });

const eye = (x: number) =>
  shape(
    "g",
    {},
    shape("ellipse", {
      cx: String(x * 1.577),
      cy: "8.5",
      fill: toneOf("blush"),
      rx: "5.2",
      ry: "2.55",
    }),
    shape("path", {
      d: `M${x} -4.2V2.4`,
      stroke: toneOf("ink"),
      "stroke-linecap": "round",
      "stroke-width": "7.6",
    }),
    shape("circle", {
      cx: String(x - 0.55),
      cy: "-3.85",
      fill: toneOf("gleam"),
      r: "1.7",
    })
  );

/**
 * Pingo at rest, exactly where the moving face starts. From the still frame of
 * face B in prototypes/pingo-motion.js. `gradientId` is unique on the page.
 */
export const stillFace = (gradientId: string) =>
  shape(
    "svg",
    { "aria-hidden": "true", viewBox: "6 3 88 92" },
    shape(
      "defs",
      {},
      shape(
        "linearGradient",
        { id: gradientId, x1: "0", x2: "0", y1: "0.14", y2: "1" },
        shape("stop", { offset: "0", "stop-color": toneOf("top") }),
        shape("stop", { offset: "0.72", "stop-color": toneOf("base") }),
        shape("stop", { offset: "1", "stop-color": toneOf("shade") })
      )
    ),
    shape("path", {
      d: "M54 8C56 24 89 32 89 57C89 79 72 92 50 92C27 92 11 78 11 57C11 35 34 25 48 9C50 7 52 7 54 8Z",
      fill: `url(#${gradientId})`,
    }),
    shape("path", {
      d: "M24 43Q26 39 31 35",
      fill: "none",
      stroke: toneOf("shine"),
      "stroke-linecap": "round",
      "stroke-width": "3.6",
    }),
    shape(
      "g",
      { transform: "translate(49.13 52.25)" },
      eye(-13),
      eye(13),
      shape("path", {
        d: "M-4.85 10.8C-2.62 15.7 2.62 15.7 4.85 10.8C2.62 15.7 -2.62 15.7 -4.85 10.8Z",
        fill: toneOf("ink"),
        stroke: toneOf("ink"),
        "stroke-linejoin": "round",
        "stroke-width": "3.25",
      })
    )
  );

/** The folded paper of his plane, inside `paperBox`. */
export const paper: readonly Drawing[] = [
  shape("path", { d: "M174 99 310 57 256 146 225 116Z", fill: toneOf("top") }),
  shape("path", {
    d: "M215 112 217 141 240 125 310 57Z",
    fill: toneOf("edge"),
  }),
  shape("path", {
    d: "M310 57 215 112 217 141 229 117Z",
    fill: toneOf("gleam"),
  }),
  shape("path", { d: "M310 57 256 146 229 117Z", fill: toneOf("shade") }),
];

/** The `viewBox` of the plane alone. */
export const paperBox = "174 57 136 89";

const SVG = "http://www.w3.org/2000/svg";

/** Draws in a page without a framework. */
export const draw = ({ attrs, children, tag }: Drawing): SVGElement => {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) {
    element.setAttribute(name, value);
  }
  element.append(...children.map(draw));
  return element;
};
