import { calm } from "./calm.ts";
import { draw, stillFace } from "./drawings.ts";
import type { Gesture } from "./gestures.ts";
import type { Turns } from "./live/circuit.ts";
import type { FaceWants } from "./stage.ts";
import { makeStage } from "./stage.ts";
import type { Tones } from "./tones.ts";
import { dye } from "./tones.ts";

type Live = typeof import("./live/index.ts");

/** By then an idle moment has had its chance, even on a slow phone. */
const PATIENCE_MILLIS = 2000;

/** What can change while a face is on the page. */
interface Changes {
  /** Tones for this face alone. The others come from `--drop*` on the page. */
  readonly colors?: Partial<Tones>;
  /** Something that is so for a while: he shows it once and holds the pose. */
  readonly holds?: Gesture | null;
  /**
   * Whether he idles: `first` in a scene of his own, `spare` only while no
   * other place does, and by default never.
   */
  readonly idles?: FaceWants["idles"];
  /** Whether he only takes the pose of what he holds, without a gesture. */
  readonly quietly?: boolean;
  /** False while he keeps his place out of sight. */
  readonly shown?: boolean;
}

export interface FaceOptions extends Changes {
  /** Whether his eyes follow a mouse while he idles. */
  readonly follows?: boolean;
  /** Whether he stands on something, and so has a shadow. Large scenes only. */
  readonly ground?: boolean;
  /** The place he is in. Faces in one place show the same moment. */
  readonly part?: string;
  /** What he flies in. He counts as seen for as long as it is. */
  readonly scene?: Element | null;
  /**
   * `given` when the page draws `stillFace` itself, and hides it for as long
   * as the element has `data-live`.
   */
  readonly still?: "drawn" | "given";
}

export interface PingoOptions {
  /** The place that goes before every other and shows over dialogs. */
  readonly front?: string;
  /** Leaves every face still until `startMotion`. */
  readonly waits?: boolean;
  /** The place where he writes while the person does. */
  readonly writer?: string;
}

const TURNS: Turns = {
  home: () => ({ duration: 240, easing: "ease-out" }),
  join: () => "ease-in-out",
};

const defined = <T extends object>(options: T) =>
  Object.fromEntries(
    Object.entries(options).filter(([, value]) => value !== undefined)
  ) as { [K in keyof T]?: Exclude<T[K], undefined> };

/**
 * Every Pingo of a page. A page makes one, because only one face moves at a
 * time and this is what gives the turn.
 */
export const makePingo = ({
  front,
  waits = false,
  writer,
}: PingoOptions = {}) => {
  const stage = makeStage({
    front,
    isCalm: () => calm.matches,
    isHidden: () => document.visibilityState === "hidden",
    writer,
  });
  /** What is over the page, the newest last. */
  const covers: Element[] = [];
  const isCovered = (face: Element) => {
    const top = covers.at(-1);
    return top !== undefined && !top.contains(face);
  };

  let arrive: (live: Live) => void = () => undefined;
  /** What moves him. If it never loads, he stays still. */
  const live = new Promise<Live>((resolve) => {
    arrive = resolve;
  });
  let started = false;
  let mounted = 0;

  /**
   * Loads what moves Pingo, at an idle moment. Call it when the page already
   * does what it is for. More calls change nothing.
   */
  const startMotion = () => {
    if (started) {
      return;
    }
    started = true;
    const load = () => {
      import("./live/index.ts").then(arrive, () => undefined);
    };
    if ("requestIdleCallback" in window) {
      requestIdleCallback(load, { timeout: PATIENCE_MILLIS });
    } else {
      setTimeout(load, 200);
    }
    document.addEventListener("visibilitychange", stage.refresh);
    calm.addEventListener("change", stage.refresh);
    for (const kind of ["pointerdown", "keydown"] as const) {
      addEventListener(kind, stage.touched, { capture: true, passive: true });
    }
  };

  /**
   * Puts Pingo in a square element. He appears still, and moves once what
   * moves him has loaded.
   */
  const mount = (host: HTMLElement, options: FaceOptions = {}) => {
    mounted += 1;
    const {
      colors = {},
      follows = false,
      ground = false,
      holds = null,
      idles = "never",
      part = `pingo-${mounted}`,
      quietly = false,
      scene,
      still = "drawn",
    } = options;
    dye(host, colors);
    let drawing: SVGElement | undefined;
    if (still === "drawn") {
      drawing = draw(stillFace(`pingo-still-${mounted}`));
      Object.assign(drawing.style, { display: "block", inset: "0" });
      Object.assign(drawing.style, { height: "100%", width: "100%" });
      if (getComputedStyle(host).position === "static") {
        host.style.position = "relative";
      }
      host.append(drawing);
    }

    let isShown = options.shown ?? true;
    // The observer only answers a frame later, and news may not wait.
    let inView = host.getClientRects().length > 0;
    let isGone = false;
    let moving: ReturnType<Live["showFace"]> | undefined;
    const onScreen = () => isShown && inView;
    const face = stage.enter(part, {
      covered: () => part !== front && isCovered(host),
      holds,
      idles,
      onScreen: onScreen(),
      quietly,
    });
    // An element that is hidden but keeps its place is in view all the same,
    // and `shown` says the rest.
    const view = new IntersectionObserver((entries) => {
      inView = entries.at(-1)?.isIntersecting ?? false;
      moving?.see(onScreen());
      face.change({ onScreen: onScreen() });
    });
    view.observe(scene ?? host);
    live.then(({ showFace }) => {
      if (!isGone) {
        moving = showFace(host, {
          follows,
          ground,
          part,
          stage,
          still: drawing,
        });
        moving.see(onScreen());
      }
    });
    if (!waits) {
      startMotion();
    }

    return {
      /** Changes what is given and leaves the rest as it is. */
      change: ({ colors: chosen, shown, ...wants }: Changes) => {
        if (chosen) {
          dye(host, chosen);
          moving?.recolor();
        }
        isShown = shown ?? isShown;
        moving?.see(onScreen());
        const { holds: held, idles: idle, quietly: quiet } = wants;
        face.change({
          ...defined({ holds: held, idles: idle, quietly: quiet }),
          onScreen: onScreen(),
        });
      },
      dispose: () => {
        isGone = true;
        view.disconnect();
        moving?.stop();
        face.leave();
        drawing?.remove();
      },
      /** Does something once, if nothing more important has the turn. */
      play: (gesture: Gesture) => stage.play(part, gesture),
    };
  };

  return {
    /**
     * Something, such as a dialog, is over the page. Every Pingo behind it
     * holds still until the function it returns is called.
     */
    cover: (surface: Element) => {
      covers.push(surface);
      stage.refresh();
      return () => {
        covers.splice(covers.lastIndexOf(surface), 1);
        stage.refresh();
      };
    },
    /**
     * Takes `plane` along when the Pingo of `part` plays `flight`. It returns
     * what ends that.
     */
    fly: (plane: HTMLElement, part: string, turns: Turns = TURNS) => {
      let isOver = false;
      let stop: (() => void) | undefined;
      live.then(({ followFlights }) => {
        if (!isOver) {
          stop = followFlights(plane, stage, part, turns);
        }
      });
      return () => {
        isOver = true;
        stop?.();
      };
    },
    mount,
    /** Another text is in the editor, so nobody is typing in it yet. */
    opened: stage.opened,
    /** Does something once in a place, whichever face shows it. */
    play: stage.play,
    startMotion,
    /** The person typed. `blank` when no text is left. */
    typed: stage.typed,
  };
};
