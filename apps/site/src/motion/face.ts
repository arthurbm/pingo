import type { Gesture } from "@pingo/mascot";
import { makePingo } from "@pingo/mascot";
import type { Life } from "./life.ts";

/** For this long after the mouse moved, his eyes are for it alone. */
const MOUSE_MILLIS = 2200;
/** With nothing new to see for this long, he keeps the look he has. */
const SETTLED_MILLIS = 1500;
/** What he does by himself has ended by then, and his eyes are open again. */
const PLAYS_MILLIS = 2300;
/** A blink takes less than this, so out of three moments one has no blink. */
const BLINK_MILLIS = 170;
const SAMPLE = 28;
const DARK = 110;

/**
 * The page has one, because it listens to the page for as long as there is a
 * page. Only its face comes and goes.
 */
let pingo: ReturnType<typeof makePingo> | undefined;

type Subject = (() => DOMRect | undefined) | undefined;

/**
 * Pingo's living face on the stage. The shared face only looks at the mouse, so
 * to show him something of the page, this says that the mouse is there. The
 * page itself only believes events that a person made.
 *
 * A face that lives is painted again and again. So once there is nothing new
 * he keeps his last look, and wakes up for whatever happens next.
 */
export const makeFace = (
  life: Life,
  host: HTMLElement,
  secret: HTMLElement
) => {
  pingo ??= makePingo();
  const face = pingo.mount(host, { follows: true, idles: "first" });
  const sample = document.createElement("canvas");
  sample.width = SAMPLE;
  sample.height = SAMPLE;
  const reader = sample.getContext("2d", { willReadFrequently: true });
  let mouseAt = Number.NEGATIVE_INFINITY;
  let subject: Subject;
  /** What catches his eye for a moment. */
  let glimpse: Subject;
  let held: Gesture | null = null;
  let isBusy = false;
  let isStill = false;
  let endSettle: (() => void) | undefined;
  let endRest: (() => void) | undefined;
  let endGlimpse: (() => void) | undefined;

  /** How much of his face is dark: less of it is while he blinks. */
  const inkNow = () => {
    const canvas = host.querySelector("canvas");
    if (!(canvas && reader)) {
      return 0;
    }
    reader.clearRect(0, 0, SAMPLE, SAMPLE);
    reader.drawImage(canvas, 0, 0, SAMPLE, SAMPLE);
    const { data } = reader.getImageData(0, 0, SAMPLE, SAMPLE);
    let dark = 0;
    for (let at = 0; at < data.length; at += 4) {
      const light = Math.max(data[at] ?? 0, data[at + 1] ?? 0);
      dark += (data[at + 3] ?? 0) > 200 ? Math.max(0, DARK - light) : 0;
    }
    return dark;
  };
  const show = (isShown: boolean) => {
    isStill = !isShown;
    face.change({ shown: isShown });
  };
  /** Waits for a moment with open eyes, and stays like that. */
  const settle = (most = 0, looks = 0) => {
    const now = inkNow();
    if (looks >= 2 && now >= most * 0.94) {
      show(false);
      return;
    }
    endSettle = life.later(BLINK_MILLIS, () =>
      settle(Math.max(most, now), looks + 1)
    );
  };
  /** Something is new, so he lives again for a while. */
  const live = (millis = SETTLED_MILLIS) => {
    endSettle?.();
    if (isStill && !isBusy) {
      show(true);
    }
    // What he holds comes to its own end.
    if (!(held || isBusy)) {
      endSettle = life.later(millis, settle);
    }
  };

  const look = () => {
    if (held || isBusy || performance.now() - mouseAt < MOUSE_MILLIS) {
      return;
    }
    live();
    const box = (glimpse ?? subject)?.();
    if (box) {
      dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: box.left + box.width / 2,
          clientY: box.top + box.height / 2,
          pointerType: "mouse",
        })
      );
    } else {
      document.dispatchEvent(new PointerEvent("pointerleave"));
    }
  };
  life.on(
    window,
    "pointermove",
    (event) => {
      if (event.isTrusted && event.pointerType === "mouse") {
        mouseAt = performance.now();
        live();
        endRest?.();
        endRest = life.later(MOUSE_MILLIS + 50, look);
      }
    },
    { passive: true }
  );
  // Another size begins with an empty drawing.
  const resized = new ResizeObserver(() => live());
  resized.observe(host);
  life.onEnd(() => {
    resized.disconnect();
    face.dispose();
    secret.removeAttribute("data-on");
  });

  return {
    /** Whoever scrolls is reading, and he does not sleep on them. */
    awake: () => {
      dispatchEvent(new Event("keydown"));
      live();
    },
    /** Keeps the last look on his face, for a device that is out of breath. */
    freeze: (isFrozen: boolean) => {
      isBusy = isFrozen;
      endSettle?.();
      show(!isFrozen);
      live();
    },
    glance: (what: () => DOMRect | undefined, millis: number) => {
      glimpse = what;
      look();
      endGlimpse?.();
      endGlimpse = life.later(millis, () => {
        glimpse = undefined;
        look();
      });
    },
    hold: (gesture: Gesture | null) => {
      held = gesture;
      live();
      face.change({ holds: gesture });
    },
    keepSecret: (isOn: boolean) => {
      secret.toggleAttribute("data-on", isOn);
    },
    /** Looks again at the same thing, because one of them moved. */
    look,
    lookAt: (what: Subject) => {
      subject = what;
      look();
    },
    play: (gesture: Gesture) => {
      live(PLAYS_MILLIS);
      face.play(gesture);
    },
  };
};

export type Face = ReturnType<typeof makeFace>;
