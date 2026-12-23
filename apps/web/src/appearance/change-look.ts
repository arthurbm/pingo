import { calm, curveOf } from "#motion";
import type { Appearance } from "./appearance.ts";
import { appearance } from "./appearance.ts";

/**
 * How another theme or drop shows when somebody picks it. The page has the new
 * colors at once either way. Another window, and the first paint, only change.
 */

/** Longer than any other fade: the whole drop fills. */
const RISE_MILLIS = 320;

/** The pictures of the drop before, which leave upwards. */
const FULL = "inset(0 -25% -12%)";
const EMPTY = "inset(0 -25% 100%)";

/** A copy of a drawing that shares no gradient with it, and so no color. */
const copyOf = (drawing: Element) => {
  const copy = drawing.cloneNode(true) as Element;
  for (const node of copy.querySelectorAll("[id]")) {
    const { id } = node;
    node.id = `${id}-before`;
    for (const user of copy.querySelectorAll(`[fill="url(#${id})"]`)) {
      user.setAttribute("fill", `url(#${node.id})`);
    }
  }
  return copy;
};

/** One Pingo as he looks now, moving or not. */
const drawingOf = (host: HTMLElement): Element | undefined => {
  const canvas = host.querySelector("canvas");
  if (host.dataset.live === undefined || !canvas) {
    const still = (
      host.dataset.pingo === undefined ? host : host.nextElementSibling
    )?.querySelector("svg");
    return still ? copyOf(still) : undefined;
  }
  const copy = canvas.cloneNode() as HTMLCanvasElement;
  copy.getContext("2d")?.drawImage(canvas, 0, 0);
  return copy;
};

/** A picture of him in the colors of `look`, whatever the page has. */
const pictureOf = (host: HTMLElement, { drop, theme }: Appearance) => {
  const picture = document.createElement("span");
  Object.assign(picture.dataset, { drop, theme });
  Object.assign(picture.style, {
    inset: "0",
    pointerEvents: "none",
    position: "absolute",
  });
  const drawing = drawingOf(host);
  if (drawing) {
    picture.append(drawing);
  }
  return picture;
};

/** Every Pingo that takes the color of the page, and those marked to rise too. */
const HOSTS = "[data-pingo], [data-rises]";

/**
 * The new color rises inside every Pingo on the page. Chosen again halfway, the
 * one before goes on above it.
 */
const rise = (change: () => void) => {
  const before = appearance.current();
  const hosts = Array.from(
    document.querySelectorAll<HTMLElement>(HOSTS)
  ).filter((host) => host.checkVisibility({ visibilityProperty: true }));
  const pictures = hosts.map((host) => {
    const picture = pictureOf(host, before);
    host.after(picture);
    return picture;
  });
  change();
  for (const picture of pictures) {
    picture
      .animate([{ clipPath: FULL }, { clipPath: EMPTY }], {
        duration: RISE_MILLIS,
        easing: curveOf("in-out"),
        fill: "forwards",
      })
      .addEventListener("finish", () => picture.remove());
  }
};

/** One short fade from the whole page to the same page in other colors. */
const crossfade = (change: () => void) => {
  // A second one ends the first, whose page is then the new one already.
  document.startViewTransition(change).ready.catch(() => undefined);
};

/** Keeps the choice and shows it. */
export const changeLook = (chosen: Partial<Appearance>) => {
  const { drop, theme } = appearance.current();
  const change = () => appearance.choose(chosen);
  if (calm.matches) {
    change();
  } else if (chosen.theme !== undefined && chosen.theme !== theme) {
    if ("startViewTransition" in document) {
      crossfade(change);
    } else {
      change();
    }
  } else if (chosen.drop !== undefined && chosen.drop !== drop) {
    rise(change);
  } else {
    change();
  }
};
