import type { Gesture } from "@pingo/mascot";
import { makePingo } from "@pingo/mascot";

/** For this long after the mouse moved, his eyes are for it alone. */
const MOUSE_MILLIS = 2200;

/**
 * Pingo's living face on the stage. The shared face only looks at the mouse, so
 * to show him something of the page, this says that the mouse is there. The
 * page itself only believes events that a person made.
 */
export const makeFace = (host: HTMLElement, secret: HTMLElement | null) => {
  const pingo = makePingo();
  const face = pingo.mount(host, { follows: true, idles: "first" });
  let mouseAt = Number.NEGATIVE_INFINITY;
  let subject: (() => DOMRect | undefined) | undefined;
  let rests: number | undefined;
  /** What catches his eye for a moment. */
  let glimpse: (() => DOMRect | undefined) | undefined;
  let glimpsed: number | undefined;

  const onPointer = (event: PointerEvent) => {
    if (event.isTrusted && event.pointerType === "mouse") {
      mouseAt = performance.now();
      clearTimeout(rests);
      rests = window.setTimeout(look, MOUSE_MILLIS + 50);
    }
  };
  addEventListener("pointermove", onPointer, { passive: true });

  const look = () => {
    if (performance.now() - mouseAt < MOUSE_MILLIS) {
      return;
    }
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

  return {
    awake: () => {
      // Whoever scrolls is reading, and he does not sleep on them.
      dispatchEvent(new Event("keydown"));
    },
    dispose: () => {
      clearTimeout(rests);
      clearTimeout(glimpsed);
      removeEventListener("pointermove", onPointer);
      face.dispose();
    },
    glance: (what: () => DOMRect | undefined, millis: number) => {
      glimpse = what;
      look();
      clearTimeout(glimpsed);
      glimpsed = window.setTimeout(() => {
        glimpse = undefined;
        look();
      }, millis);
    },
    hold: (gesture: Gesture | null) => face.change({ holds: gesture }),
    keepSecret: (isOn: boolean) => {
      secret?.toggleAttribute("data-on", isOn);
    },
    /** Keeps the last look on his face, for a device that is out of breath. */
    freeze: (isStill: boolean) => face.change({ shown: !isStill }),
    /** Looks again at the same thing, because one of them moved. */
    look,
    lookAt: (what: (() => DOMRect | undefined) | undefined) => {
      subject = what;
      look();
    },
    play: (gesture: Gesture) => face.play(gesture),
  };
};

export type Face = ReturnType<typeof makeFace>;
