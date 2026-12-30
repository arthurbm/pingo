import { Effect } from "effect";
import { Component, Mount } from "effect/ui";
import { usedPointer } from "#last-input";
import { calm, curveOf, millisOf } from "#motion";

/** A click this long ago did not open it. */
const SOON_MILLIS = 600;
/** How far what comes from no card rises, in pixels. */
const RISE = 16;
/** Going back takes this much of the time of coming. */
const CLOSING = 0.8;
/** The corners of a card. See `note-card.ts`. */
const CARD_CORNER = "0.75rem";

/**
 * Who hears that the browser goes back. The router hears it too, and draws at
 * once. Listeners of the window run in the order they came, so this one is here
 * from the start, before there is a router.
 */
const goingBack = new Set<(event: PopStateEvent) => void>();
addEventListener("popstate", (event) => {
  for (const hear of goingBack) {
    hear(event);
  }
});

type Box = Pick<DOMRect, "height" | "left" | "top" | "width">;

/** The panel as it was last seen, for when it is gone. */
interface Seen {
  readonly box: Box;
  /** How much of it showed, if it was still on its way in. */
  readonly opacity: number;
  readonly scrolled: readonly (readonly [Element, number])[];
}

/** What would make a picture answer in place of the real thing. */
const MARKS = [
  "aria-describedby",
  "data-card",
  "data-item",
  "data-panel",
  "data-scroller",
  "href",
  "id",
];

/** Something to look at, `box` large, from the corner of the page it is in. */
const asPicture = (picture: HTMLElement, { height, width }: Box) => {
  // A drawing finds its own colors by their IDs.
  for (const node of [picture, ...picture.querySelectorAll(":not(svg *)")]) {
    for (const mark of MARKS) {
      node.removeAttribute(mark);
    }
  }
  picture.inert = true;
  picture.ariaHidden = "true";
  Object.assign(picture.style, {
    height: `${height}px`,
    left: "0",
    margin: "0",
    maxHeight: "none",
    maxWidth: "none",
    position: "absolute",
    top: "0",
    transformOrigin: "0 0",
    width: `${width}px`,
  });
  return picture;
};

const cardOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-item="${CSS.escape(id)}"]`);

const isInSight = (card: Element) => {
  const seen = card.closest("[data-grid]")?.getBoundingClientRect();
  const box = card.getBoundingClientRect();
  return seen !== undefined && box.bottom > seen.top && box.top < seen.bottom;
};

interface Desk {
  readonly shade: HTMLElement | null;
  /** An empty layer as large as the desk, under the panel. */
  readonly surface: HTMLElement;
}

/** One text is on its way out before the other shows, or neither is legible. */
const leaves = (element: Element, from: number, duration: number) =>
  element.animate([{ opacity: from }, { opacity: 0 }], {
    duration: duration * 0.35,
    easing: curveOf("out"),
    fill: "forwards",
  });
const comes = (element: Element, duration: number) =>
  element.animate([{ opacity: 0 }, { opacity: 1 }], {
    delay: duration * 0.12,
    duration: duration * 0.4,
    easing: curveOf("out"),
    fill: "backwards",
  });

/** The one movement at a time between a card and its panel. */
const makeSurface = ({ shade, surface }: Desk) => {
  let running: Animation[] = [];
  /** What shows where the moving box is, with nothing to see but a shadow. */
  let frame: HTMLElement | undefined;
  let leaving = new MutationObserver(() => undefined);
  const isMoving = () => running[0]?.playState === "running";
  const stop = () => {
    for (const animation of running) {
      animation.cancel();
    }
    running = [];
    frame = undefined;
    leaving.disconnect();
    surface.replaceChildren();
  };
  /**
   * A work computer can lose a **Note** at any moment, and then no picture of it
   * may stay either.
   */
  const goesWith = (card: HTMLElement) => {
    leaving.disconnect();
    leaving = new MutationObserver(() => {
      if (!card.isConnected) {
        stop();
      }
    });
    // With the last card goes the whole list.
    if (surface.parentElement) {
      leaving.observe(surface.parentElement, {
        childList: true,
        subtree: true,
      });
    }
  };
  /** Only pictures are left, and those of a movement that ended go. */
  const run = (animations: readonly Animation[]) => {
    running = [...animations];
    const [longest] = running;
    longest?.addEventListener("finish", () => {
      if (running[0] === longest) {
        stop();
      }
    });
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
  const origin = () => surface.getBoundingClientRect();
  /** Where something at the corner of the desk is drawn to cover `box`. */
  const onto = (box: Box, width: number) => {
    const { left, top } = origin();
    return `translate(${box.left - left}px, ${box.top - top}px) scale(${box.width / width})`;
  };
  /** Cuts a layer as large as the desk to `box`. */
  const cutTo = (box: Box, corner: string) => {
    const desk = origin();
    const top = box.top - desk.top;
    const left = box.left - desk.left;
    return `inset(${top}px ${desk.width - left - box.width}px ${desk.height - top - box.height}px ${left}px round ${corner})`;
  };
  /** The box under everything: its place, its color and its shadow. */
  const makeBox = (
    from: Box,
    to: Box,
    /** Whether it has its shadow at the end, or at the start. */
    shadow: 0 | 1,
    options: KeyframeAnimationOptions
  ) => {
    const stage = document.createElement("div");
    stage.className = "absolute inset-0";
    frame = document.createElement("div");
    frame.className =
      "absolute rounded-2xl md:shadow-[0_24px_70px_var(--shadow)]";
    asPicture(frame, { height: 100, left: 0, top: 0, width: 100 });
    surface.replaceChildren(frame, stage);
    const { left, top } = origin();
    const over = (box: Box) =>
      `translate(${box.left - left}px, ${box.top - top}px) scale(${box.width / 100}, ${box.height / 100})`;
    return {
      moves: frame.animate(
        [
          { opacity: 1 - shadow, transform: over(from) },
          { opacity: shadow, transform: over(to) },
        ],
        options
      ),
      stage,
    };
  };
  const look = (element: Element) => {
    const { backgroundColor, borderTopLeftRadius } = getComputedStyle(element);
    return { color: backgroundColor, corner: borderTopLeftRadius };
  };
  /** A card without its own surface, because the box has the same color. */
  const cardPicture = (card: HTMLElement, box: Box) => {
    const picture = asPicture(card.cloneNode(true) as HTMLElement, box);
    picture.style.background = "none";
    picture.style.borderColor = "transparent";
    return picture;
  };
  return {
    /** Where it is, if it is on its way. */
    box: (): Box | undefined =>
      isMoving() ? frame?.getBoundingClientRect() : undefined,
    /** The new content of a panel that was open already. */
    change: (panel: HTMLElement) => {
      stop();
      // The panel itself stays, or the page behind it would show.
      run(
        Array.from(panel.firstElementChild?.children ?? [], (part) =>
          part.animate(
            [{ opacity: 0, transform: `translateY(${RISE / 2}px)` }, {}],
            { duration: millisOf("move"), easing: curveOf("out") }
          )
        )
      );
    },
    grow: (panel: HTMLElement, from: Box, card: HTMLElement | null) => {
      const duration = millisOf("grow");
      const dims = dim(1, duration);
      stop();
      const to = panel.getBoundingClientRect();
      const options = { duration, easing: curveOf("drawer") };
      const { color, corner } = look(panel);
      const { moves, stage } = makeBox(from, to, 1, options);
      const cut = [
        { clipPath: cutTo(from, CARD_CORNER) },
        { clipPath: cutTo(to, corner) },
      ];
      const fades: Animation[] = [];
      if (card) {
        goesWith(card);
        const picture = cardPicture(card, from);
        stage.append(picture);
        fades.push(
          stage.animate(
            [{ backgroundColor: look(card).color }, { backgroundColor: color }],
            options
          ),
          picture.animate(
            [
              { transform: onto(from, from.width) },
              { transform: onto(to, from.width) },
            ],
            options
          ),
          leaves(picture, 1, duration)
        );
      } else {
        stage.style.backgroundColor = color;
      }
      run([
        moves,
        ...fades,
        stage.animate(cut, options),
        // The layer of the panel is as large as the desk, so one cut fits both.
        ...(panel.parentElement
          ? [panel.parentElement.animate(cut, options)]
          : []),
        panel.animate(
          [
            {
              transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`,
              transformOrigin: "0 0",
            },
            { transform: "none", transformOrigin: "0 0" },
          ],
          options
        ),
        comes(panel, duration),
        ...dims(),
      ]);
    },
    /** For what comes from no card on the page. */
    rise: (panel: HTMLElement) => {
      const options = { duration: millisOf("move"), easing: curveOf("out") };
      const dims = dim(1, options.duration);
      stop();
      run([
        panel.animate(
          [{ opacity: 0, transform: `translateY(${RISE}px)` }, {}],
          options
        ),
        ...dims(),
      ]);
    },
    shrink: (panel: HTMLElement, from: Box, card: HTMLElement, seen: Seen) => {
      const duration = millisOf("grow") * CLOSING;
      const dims = dim(0, duration);
      const to = card.getBoundingClientRect();
      stop();
      const options = { duration, easing: curveOf("drawer") };
      const { moves, stage } = makeBox(from, to, 0, options);
      const gone = asPicture(panel, seen.box);
      const picture = cardPicture(card, to);
      goesWith(card);
      stage.append(gone, picture);
      for (const [element, top] of seen.scrolled) {
        element.scrollTop = top;
      }
      const { color, corner } = look(gone);
      run([
        moves,
        // The card itself is under it by then, with its border and its focus.
        stage.animate([{ opacity: 1 }, { opacity: 0 }], {
          delay: duration * 0.7,
          duration: duration * 0.3,
        }),
        stage.animate(
          [
            { backgroundColor: color, clipPath: cutTo(from, corner) },
            {
              backgroundColor: look(card).color,
              clipPath: cutTo(to, CARD_CORNER),
            },
          ],
          options
        ),
        gone.animate(
          [
            { transform: onto(from, seen.box.width) },
            { transform: onto(to, seen.box.width) },
          ],
          options
        ),
        leaves(gone, seen.opacity, duration),
        picture.animate(
          [
            { transform: onto(from, to.width) },
            { transform: onto(to, to.width) },
          ],
          options
        ),
        comes(picture, duration),
        ...dims(),
      ]);
    },
    /** For what goes back to no card on the page. */
    sink: (panel: HTMLElement, seen: Seen) => {
      const options = { duration: millisOf("swap"), easing: curveOf("out") };
      const dims = dim(0, options.duration);
      stop();
      const gone = asPicture(panel, seen.box);
      surface.append(gone);
      for (const [element, top] of seen.scrolled) {
        element.scrollTop = top;
      }
      const at = onto(seen.box, seen.box.width);
      run([
        gone.animate(
          [
            { opacity: seen.opacity, transform: at },
            { opacity: 0, transform: `translateY(${RISE / 2}px) ${at}` },
          ],
          options
        ),
        ...dims(),
      ]);
    },
    stop,
  };
};

/** What somebody just clicked, for as long as it can be why a panel opens. */
const makePressed = () => {
  let at = Number.NEGATIVE_INFINITY;
  let card: string | undefined;
  const isSoon = () => performance.now() - at < SOON_MILLIS;
  return {
    /** Whether the person just did something with a finger or a mouse. */
    any: isSoon,
    is: (id: string) => card === id && isSoon(),
    press: (event: Event) => {
      const { target } = event;
      // From the keyboard it is a click without a count.
      if (event instanceof MouseEvent && event.detail === 0) {
        return;
      }
      at = performance.now();
      card =
        target instanceof Element
          ? target.closest<HTMLElement>("[data-card]")?.dataset.card
          : undefined;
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
  let last: Seen | undefined;
  /** The browser moved the page itself, as Safari does under a finger. */
  let moved = false;

  const mayMove = () =>
    usedPointer() && pressed.any() && !(calm.matches || moved);
  const opened = (id: string, panel: HTMLElement) => {
    const box = moving.box();
    const card = cardOf(id);
    if (!mayMove()) {
      moving.stop();
    } else if (box) {
      moving.grow(panel, box, null);
    } else if (card && pressed.is(id)) {
      moving.grow(panel, card.getBoundingClientRect(), card);
    } else {
      moving.rise(panel);
    }
  };
  const closed = (id: string, panel: HTMLElement) => {
    const card = cardOf(id);
    if (!(last && mayMove())) {
      moving.stop();
    } else if (card && isInSight(card)) {
      moving.shrink(panel, moving.box() ?? last.box, card, last);
    } else {
      moving.sink(panel, last);
    }
  };
  /** Closing removes the panel, so what it looked like is known before that. */
  const measure = () => {
    if (!open) {
      return;
    }
    const { panel } = open;
    last = {
      box: moving.box()
        ? (last?.box ?? desk.getBoundingClientRect())
        : panel.getBoundingClientRect(),
      opacity: Number(getComputedStyle(panel).opacity),
      scrolled: Array.from(
        panel.querySelectorAll("[data-scroller], textarea"),
        (element) => [element, element.scrollTop] as const
      ),
    };
  };
  return {
    /** The same panel shows something else. */
    changed: () => {
      const id = open?.panel.dataset.panel;
      if (!(open && id !== undefined) || id === open.id) {
        return;
      }
      open = { ...open, id };
      // Whoever writes goes on writing.
      if (mayMove() && !document.activeElement?.matches("input, textarea")) {
        moving.change(open.panel);
      }
    },
    follow: () => {
      const before = open;
      const panel = desk.querySelector<HTMLElement>("[data-panel]");
      const id = panel?.dataset.panel;
      open = panel && id !== undefined ? { id, panel } : undefined;
      if (open && open.panel !== before?.panel) {
        opened(open.id, open.panel);
      } else if (before && !open) {
        closed(before.id, before.panel);
      }
      moved = false;
    },
    left: (event: PopStateEvent) => {
      measure();
      moved = event.hasUAVisualTransition;
      pressed.press(event);
    },
    measure,
    press: pressed.press,
    stop: moving.stop,
  };
};

/**
 * A card that is clicked grows into the panel with its **Note**, and closing
 * takes it back. Card and note are one box on the way, as wide as each other,
 * and one fades into the other, so there is text to see all the time. Anything
 * else that opens rises a little, and goes the same way.
 *
 * The panel itself is there from the start, for the cursor and every key. What
 * is gone is only a picture, and never stays longer than its movement.
 *
 * It goes on an empty layer over the grid, beside the shade and the panel, which
 * has `data-panel` with the ID of what is open.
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
        const { changed, follow, left, measure, press, stop } = followPanel(
          desk,
          surface
        );
        const changes = new MutationObserver(follow);
        changes.observe(desk, { childList: true });
        const contents = new MutationObserver(changed);
        contents.observe(desk, {
          attributeFilter: ["data-panel"],
          subtree: true,
        });
        const listening = new AbortController();
        const early = { capture: true, signal: listening.signal };
        addEventListener("click", press, early);
        addEventListener("pointerdown", measure, early);
        goingBack.add(left);
        follow();
        return () => {
          stop();
          changes.disconnect();
          contents.disconnect();
          listening.abort();
          goingBack.delete(left);
        };
      }),
      (stop) => Effect.sync(stop)
    ).pipe(Effect.as(Component.noop))
);
