import { pointerGaze } from "open-bot-avatar";
import { calm } from "../calm.ts";
import type { Stage } from "../stage.ts";
import type { Tones } from "../tones.ts";
import { readTones } from "../tones.ts";
import type { Actor, Picture } from "./actor.ts";
import { makeActor } from "./actor.ts";
import { MARGIN, paint, SIDE } from "./paint.ts";

export { followFlights } from "./circuit.ts";

/**
 * Everything that makes the face move. `makePingo` loads it late, so nothing
 * else may import from here.
 */

/** The still SVG starts at (6, 3) and is 92 tall, centered in a square. */
const SQUARE = { side: 92, x: 4, y: 3 };
const percent = (units: number) => `${(100 * units) / SQUARE.side}%`;

/** Small faces have thin lines, so they always get two pixels for each. */
const SHARPEST = 2;

interface Face {
  readonly actor: Actor;
  readonly draw: (picture: Picture) => void;
  readonly follows: boolean;
  readonly host: HTMLElement;
  seen: boolean;
  tones: Tones;
}

interface Place {
  readonly actor: Actor;
  readonly faces: Set<Face>;
}

type Watched = Pick<Stage, "watch">;

/** The places of each stage. A page has one, and a gallery has many. */
const stages = new Map<Watched, Map<string, Place>>();
let pointer: { readonly x: number; readonly y: number } | undefined;

const everyPlace = () =>
  Array.from(stages.values(), (places) => [...places.values()]).flat();

let watching = false;
/** Follows the mouse, and the theme and drop, for every face together. */
const watch = () => {
  if (watching) {
    return;
  }
  watching = true;
  addEventListener(
    "pointermove",
    ({ clientX, clientY, pointerType }) => {
      pointer =
        pointerType === "mouse" ? { x: clientX, y: clientY } : undefined;
    },
    { passive: true }
  );
  document.addEventListener("pointerleave", () => {
    pointer = undefined;
  });
  new MutationObserver(() => {
    for (const { actor, faces } of everyPlace()) {
      for (const face of faces) {
        face.tones = readTones(face.host);
      }
      actor.repaint();
    }
  }).observe(document.documentElement, { attributes: true });
};

const placeOf = (part: string, stage: Watched): Place => {
  const places = stages.get(stage) ?? new Map<string, Place>();
  stages.set(stage, places);
  const known = places.get(part);
  if (known) {
    return known;
  }
  const faces = new Set<Face>();
  const actor = makeActor({
    isCalm: () => calm.matches,
    paint: (picture) => {
      for (const face of faces) {
        face.draw(picture);
      }
    },
    target: () => {
      const face = [...faces].find(({ follows, seen }) => follows && seen);
      return face && pointer
        ? pointerGaze(pointer, face.host.getBoundingClientRect())
        : null;
    },
  });
  actor.pause();
  stage.watch(part, actor.perform);
  const place = { actor, faces };
  places.set(part, place);
  return place;
};

/**
 * Puts the moving face in `host`, over the still one. All faces of one place
 * show the same moment, so he keeps his pose when an editor replaces another.
 */
export const showFace = (
  host: HTMLElement,
  {
    follows,
    ground,
    part,
    stage,
    still,
  }: {
    /** Whether his eyes follow a mouse while he idles. */
    readonly follows: boolean;
    /** Whether he stands on something, and so has a shadow. */
    readonly ground: boolean;
    readonly part: string;
    readonly stage: Watched;
    /** The still face to hide once this one is drawn. */
    readonly still?: SVGElement | undefined;
  }
) => {
  watch();
  const { actor, faces } = placeOf(part, stage);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  Object.assign(canvas.style, {
    height: percent(SIDE),
    left: percent(-MARGIN - SQUARE.x),
    // The style of the page keeps a canvas within its parent.
    maxWidth: "none",
    position: "absolute",
    top: percent(-MARGIN - SQUARE.y),
    width: percent(SIDE),
  });

  const face: Face = {
    actor,
    draw: (picture) => {
      if (!(context && face.seen && canvas.width > 1)) {
        return;
      }
      paint(context, picture, face.tones, { ground });
      // Only now is there something to show in place of the still face.
      host.dataset.live = "";
      still?.style.setProperty("visibility", "hidden");
    },
    follows,
    host,
    seen: false,
    tones: readTones(host),
  };
  canvas.width = 1;
  host.append(canvas);
  faces.add(face);

  const wake = () => {
    if ([...faces].some(({ seen }) => seen)) {
      actor.resume();
    } else {
      actor.pause();
    }
  };
  const resized = new ResizeObserver(([entry]) => {
    const width = entry?.contentRect.width ?? 0;
    const pixels = Math.ceil(
      ((width * SIDE) / SQUARE.side) * Math.max(SHARPEST, devicePixelRatio)
    );
    if (width > 0 && pixels !== canvas.width) {
      canvas.width = pixels;
      canvas.height = pixels;
      actor.repaint();
    }
  });
  resized.observe(host);

  return {
    /** Takes the colors in force again. */
    recolor: () => {
      face.tones = readTones(host);
      actor.repaint();
    },
    /** Whether this copy is on screen. Nothing is drawn while none is. */
    see: (seen: boolean) => {
      if (seen === face.seen) {
        return;
      }
      face.seen = seen;
      if (seen) {
        face.tones = readTones(host);
        actor.repaint();
      }
      wake();
    },
    stop: () => {
      resized.disconnect();
      faces.delete(face);
      canvas.remove();
      delete host.dataset.live;
      still?.style.removeProperty("visibility");
      wake();
    },
  };
};
