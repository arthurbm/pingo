import { Effect } from "effect";
import { Component, Mount } from "effect/ui";
import { usedPointer } from "#last-input";
import { calm, curveOf, millisOf } from "#motion";

/** The text starts to show once the surface is on its way. */
const TEXT_AFTER_MILLIS = 60;
/** Going back is a little faster than coming. */
const CLOSE_MILLIS = 200;
/** A click this long ago did not open it. */
const SOON_MILLIS = 600;

type Box = Pick<DOMRect, "height" | "left" | "top" | "width">;

/** How something with the size of `to` is drawn to cover `from`. */
const covering = (from: Box, to: Box) =>
  `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;

const cardOf = (id: string) =>
  document.querySelector(`[data-item="${CSS.escape(id)}"]`);

const isInSight = (card: Element) => {
  const seen = card.closest("[data-grid]")?.getBoundingClientRect();
  const box = card.getBoundingClientRect();
  return seen !== undefined && box.bottom > seen.top && box.top < seen.bottom;
};

interface Desk {
  readonly shade: HTMLElement | null;
  readonly surface: HTMLElement;
}

/** The one movement at a time between a card and its panel. */
const makeSurface = ({ shade, surface }: Desk) => {
  let running: Animation[] = [];
  const isMoving = () => running[0]?.playState === "running";
  const stop = () => {
    for (const animation of running) {
      animation.cancel();
    }
    running = [];
  };
  /** Dims the page behind it from what it is now, or shows it again. */
  const dim = (to: 0 | 1, duration: number) => {
    const from =
      shade && isMoving() ? getComputedStyle(shade).opacity : `${1 - to}`;
    return () =>
      shade
        ? [
            shade.animate([{ opacity: from }, { opacity: to }], {
              duration,
              easing: curveOf("out"),
            }),
          ]
        : [];
  };
  const place = ({ height, left, top, width }: Box) => {
    const { left: x = 0, top: y = 0 } =
      surface.parentElement?.getBoundingClientRect() ?? {};
    Object.assign(surface.style, {
      height: `${height}px`,
      left: `${left - x}px`,
      top: `${top - y}px`,
      width: `${width}px`,
    });
  };
  return {
    /** Where it is, if it is on its way. */
    box: (): Box | undefined =>
      isMoving() ? surface.getBoundingClientRect() : undefined,
    grow: (panel: HTMLElement, from: Box) => {
      const duration = millisOf("move");
      const dims = dim(1, duration);
      stop();
      const to = panel.getBoundingClientRect();
      place(to);
      const options = { duration, easing: curveOf("in-out") };
      running = [
        surface.animate(
          [
            { opacity: 1, transform: covering(from, to) },
            { opacity: 1, transform: "none" },
          ],
          options
        ),
        // The panel goes along at its own size, cut to the surface.
        panel.animate(
          [
            {
              clipPath: `inset(0 ${to.width - from.width}px ${to.height - from.height}px 0 round 0.75rem)`,
              transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`,
            },
            { clipPath: "inset(0 0 0 0 round 1rem)", transform: "none" },
          ],
          options
        ),
        panel.animate([{ opacity: 0 }, { opacity: 1 }], {
          delay: TEXT_AFTER_MILLIS,
          duration: duration - TEXT_AFTER_MILLIS,
          easing: curveOf("out"),
          fill: "backwards",
        }),
        ...dims(),
      ];
    },
    shrink: (from: Box, to: Box) => {
      const dims = dim(0, CLOSE_MILLIS);
      stop();
      place(from);
      running = [
        surface.animate(
          [{ transform: "none" }, { transform: covering(to, from) }],
          { duration: CLOSE_MILLIS, easing: curveOf("in-out") }
        ),
        // The card is under it, and shows its text again as it arrives.
        surface.animate(
          [{ opacity: 1 }, { offset: 0.5, opacity: 1 }, { opacity: 0 }],
          { duration: CLOSE_MILLIS }
        ),
        ...dims(),
      ];
    },
    stop,
  };
};

/** The card that somebody clicked, for as long as it can be why a panel opens. */
const makePressed = () => {
  let pressed: { readonly at: number; readonly id: string } | undefined;
  return {
    is: (id: string) =>
      pressed?.id === id && performance.now() - pressed.at < SOON_MILLIS,
    press: ({ detail, target }: MouseEvent) => {
      const id =
        target instanceof Element
          ? target.closest<HTMLElement>("[data-card]")?.dataset.card
          : undefined;
      // From the keyboard it is a click without a count.
      if (id !== undefined && detail > 0) {
        pressed = { at: performance.now(), id };
      }
    },
  };
};

const followPanel = (desk: HTMLElement, surface: HTMLElement) => {
  const moving = makeSurface({
    shade: desk.querySelector<HTMLElement>("[data-shade]"),
    surface,
  });
  const pressed = makePressed();
  let open: { readonly id: string; readonly panel: HTMLElement } | undefined;
  let last: Box | undefined;
  /** The browser moved the page itself, as Safari does under a finger. */
  let moved = false;

  const mayMove = () => usedPointer() && !(calm.matches || moved);
  const opened = (id: string, panel: HTMLElement) => {
    const from = moving.box() ?? cardOf(id)?.getBoundingClientRect();
    if (from && pressed.is(id) && mayMove()) {
      moving.grow(panel, from);
    } else {
      moving.stop();
    }
  };
  const closed = (id: string) => {
    const card = cardOf(id);
    const from = moving.box() ?? last;
    if (card && from && isInSight(card) && mayMove()) {
      moving.shrink(from, card.getBoundingClientRect());
    } else {
      moving.stop();
    }
  };
  return {
    follow: () => {
      const before = open;
      const panel = desk.querySelector<HTMLElement>("[data-panel]");
      const id = panel?.dataset.panel;
      open = panel && id !== undefined ? { id, panel } : undefined;
      if (open && open.panel !== before?.panel) {
        opened(open.id, open.panel);
      } else if (before && !open) {
        closed(before.id);
      }
      moved = false;
    },
    left: ({ hasUAVisualTransition }: PopStateEvent) => {
      moved = hasUAVisualTransition;
    },
    /** Closing removes the panel, so its place is known before that. */
    measure: () => {
      if (open) {
        const { panel } = open;
        last = panel.getBoundingClientRect();
        // The same panel may show another one by now.
        open = { id: panel.dataset.panel ?? open.id, panel };
      }
    },
    press: pressed.press,
    stop: moving.stop,
  };
};

/**
 * A card that is clicked grows into the panel with its **Note**, and closing
 * takes it back. What grows is an empty surface behind the panel, so no text is
 * ever stretched. The panel is there from the start, cut to that surface, and
 * is gone at once when it closes.
 *
 * It goes on the empty surface, beside the shade and the panel, which has
 * `data-panel` with the ID of what is open.
 */
export const GrowsFromCard = Mount.make(
  "GrowsFromCard",
  {},
  (surface: HTMLElement) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const desk = surface.parentElement;
        if (!desk) {
          return () => undefined;
        }
        const { follow, left, measure, press, stop } = followPanel(
          desk,
          surface
        );
        const changes = new MutationObserver(follow);
        changes.observe(desk, { childList: true });
        const early = { capture: true };
        desk.addEventListener("click", press, early);
        addEventListener("pointerdown", measure, early);
        addEventListener("popstate", measure, early);
        addEventListener("popstate", left, early);
        follow();
        return () => {
          stop();
          changes.disconnect();
          desk.removeEventListener("click", press, early);
          removeEventListener("pointerdown", measure, early);
          removeEventListener("popstate", measure, early);
          removeEventListener("popstate", left, early);
        };
      }),
      (stop) => Effect.sync(stop)
    ).pipe(Effect.as(Component.noop))
);
