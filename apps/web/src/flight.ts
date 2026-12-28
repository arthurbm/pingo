import { draw, paper, paperBox } from "@pingo/mascot";
import { calm, curveOf, millisOf } from "#motion";

/**
 * A small paper plane across the page, over everything. It is a picture that
 * comes and goes by itself: it takes no click, and nothing waits for it.
 */

interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where the marked element is, such as `data-plane="code"`, if it is there. */
export const boxOf = (mark: string): DOMRect | undefined => {
  const boxes = Array.from(
    document.querySelectorAll(`[data-plane="${mark}"]`),
    (node) => node.getBoundingClientRect()
  );
  return boxes.find(({ width }) => width > 0);
};

export const middleOf = ({ height, left, top, width }: DOMRect): Point => ({
  x: left + width / 2,
  y: top + height / 2,
});

/** How it turns on its way: into the page, to a place on it, or out of it. */
export const ways = {
  /** Into the card of a new note, where it gets smaller. */
  kept: [
    { opacity: 0, transform: "rotate(16deg) scale(.9)" },
    { offset: 0.2, opacity: 1, transform: "rotate(14deg) scale(1)" },
    { offset: 0.82, opacity: 1, transform: "rotate(-14deg) scale(.85)" },
    { opacity: 0, transform: "rotate(-20deg) scale(.6)" },
  ],
  lands: [
    { opacity: 0, transform: "rotate(34deg) scale(1.5)" },
    { offset: 0.2, opacity: 1, transform: "rotate(36deg) scale(1.45)" },
    { offset: 0.8, opacity: 1, transform: "rotate(18deg) scale(1.2)" },
    { opacity: 1, transform: "rotate(8deg) scale(1.15)" },
  ],
  leaves: [
    { opacity: 0, transform: "rotate(-4deg) scale(.7)" },
    { offset: 0.18, opacity: 1, transform: "rotate(-12deg) scale(1.1)" },
    { opacity: 1, transform: "rotate(-38deg) scale(1.4)" },
  ],
} as const satisfies Record<string, readonly Keyframe[]>;

const box = (width = "", height = "") => {
  const element = document.createElement("div");
  Object.assign(element.style, { height, width });
  return element;
};

/** The middle of the plane goes `from` one point `to` another. */
export const flyPlane = (
  from: Point,
  to: Point,
  way: keyof typeof ways
): Animation | undefined => {
  if (calm.matches) {
    return;
  }
  const picture = draw({
    attrs: { height: "100%", viewBox: paperBox, width: "100%" },
    children: paper,
    tag: "svg",
  });
  // One element for each axis, because each has a curve of its own.
  const plane = box("2.625rem", "1.75rem");
  const up = box();
  const across = box();
  plane.style.translate = "-50% -50%";
  plane.append(picture);
  up.append(plane);
  across.append(up);
  across.ariaHidden = "true";
  Object.assign(across.style, {
    left: "0",
    pointerEvents: "none",
    position: "fixed",
    top: "0",
    zIndex: "20",
  });
  document.body.append(across);

  const options = { duration: millisOf("flight"), fill: "both" as const };
  const along = (axis: "X" | "Y", start: number, end: number) => [
    { transform: `translate${axis}(${start}px)` },
    { transform: `translate${axis}(${end}px)` },
  ];
  across.animate(along("X", from.x, to.x), {
    ...options,
    easing: curveOf("out"),
  });
  up.animate(along("Y", from.y, to.y), {
    ...options,
    easing: curveOf("in-out"),
  });
  const turning = plane.animate([...ways[way]], options);
  const land = () => {
    across.remove();
  };
  if (way === "lands") {
    // It stays a moment where it landed, and fades with what is under it.
    turning.addEventListener("finish", () => {
      across
        .animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: millisOf("swap"),
          easing: curveOf("out"),
          fill: "both",
        })
        .addEventListener("finish", land);
    });
  } else {
    turning.addEventListener("finish", land);
  }
  return turning;
};
