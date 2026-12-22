import type { Look } from "#glide";
import { glide, HOME, lookOf } from "#glide";
import type { Leave, Place } from "./plan-moves.ts";

/** What fades out gets this small. */
export const SMALL = 0.96;
/** How far one goes towards a place out of sight, in pixels. */
const AWAY = 90;

/** What would make a picture answer in place of the real thing. */
const MARKS = [
  "aria-describedby",
  "data-card",
  "data-item",
  "data-sortable-item",
  "href",
  "id",
];

const pictureOf = (element: HTMLElement, place: Place) => {
  const picture = element.cloneNode(true) as HTMLElement;
  for (const node of [picture, ...picture.querySelectorAll("*")]) {
    for (const mark of MARKS) {
      node.removeAttribute(mark);
    }
  }
  picture.inert = true;
  picture.ariaHidden = "true";
  Object.assign(picture.style, {
    height: `${place.height}px`,
    left: `${place.x}px`,
    margin: "0",
    pointerEvents: "none",
    position: "absolute",
    top: `${place.y}px`,
    width: `${place.width}px`,
  });
  return picture;
};

/**
 * What an element that is gone looked like, while it fades from a list. The
 * element itself leaves at once, so nothing that acts on it has to wait.
 */
export const makePictures = (list: HTMLElement) => {
  const layer = document.createElement("div");
  layer.style.position = "absolute";
  layer.style.inset = "0 0 auto";
  layer.dataset.pictures = "";
  const shown = new Map<
    string,
    { readonly picture: HTMLElement; readonly place: Place }
  >();
  const drop = (id: string) => {
    shown.get(id)?.picture.remove();
    shown.delete(id);
    if (shown.size === 0) {
      layer.remove();
    }
  };
  return {
    add: (
      { id, toward }: Leave,
      element: HTMLElement,
      place: Place,
      /** Where the places of the list are counted from. */
      origin: { readonly x: number; readonly y: number }
    ) => {
      drop(id);
      const picture = pictureOf(element, place);
      if (!layer.isConnected) {
        // Before the rest, so that what closes the gap goes over it.
        list.prepend(layer);
      }
      layer.style.translate = `${origin.x}px ${origin.y}px`;
      layer.append(picture);
      shown.set(id, { picture, place });
      const to =
        toward === 0
          ? { ...HOME, opacity: 0, scale: SMALL }
          : { ...HOME, opacity: 0, y: toward * AWAY };
      const end = () => {
        if (shown.get(id)?.picture === picture) {
          drop(id);
        }
      };
      const fade = glide(picture, lookOf(element), {
        duration: toward === 0 ? "swap" : "move",
        to,
      });
      if (fade) {
        fade.addEventListener("finish", end);
      } else {
        end();
      }
    },
    /** Leaves no picture of what this browser does not have any more. */
    keep: (isKept: (id: string) => boolean) => {
      for (const id of shown.keys()) {
        if (!isKept(id)) {
          drop(id);
        }
      }
    },
    /** Takes a picture away, and says how it looked on its way out. */
    take: (id: string): { look: Look; place: Place } | undefined => {
      const known = shown.get(id);
      if (!known) {
        return;
      }
      const look = lookOf(known.picture);
      drop(id);
      return { look, place: known.place };
    },
  };
};
