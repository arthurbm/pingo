import { Effect, Schema, Stream } from "effect";
import { Component, Mount } from "effect/ui";
import { glide, HOME, lookOf, stop } from "#glide";
import { pingo } from "#mascot/pingo";
import { afterBurst } from "./burst.ts";
import { Moves } from "./moves.ts";
import { makePictures, SMALL } from "./pictures.ts";
import type { Move, Place, Plan, Scene, View } from "./plan-moves.ts";
import { planMoves } from "./plan-moves.ts";

/** What lands starts this much above its place, in pixels. */
const ABOVE = -8;

interface Item {
  readonly element: HTMLElement;
  readonly place: Place;
}

/** Where an element is placed, whatever moves it meanwhile. */
const measured = (element: HTMLElement, list: HTMLElement): Place => {
  let [x, y] = [0, 0];
  let at: Element | null = element;
  while (at instanceof HTMLElement && at !== list) {
    x += at.offsetLeft;
    y += at.offsetTop;
    at = at.offsetParent;
  }
  return { height: element.offsetHeight, width: element.offsetWidth, x, y };
};

/**
 * The same, from what a view wrote on the elements, in rem. The page does not
 * have to be laid out for it, which counts with ten changes in a row.
 */
const written = (element: HTMLElement, list: HTMLElement, rem: number) => {
  const pixels = (value: string | undefined) =>
    (Number.parseFloat(value ?? "") || 0) * rem;
  const { height, left, width } = element.style;
  let y = 0;
  for (
    let at: HTMLElement | null = element;
    at && at !== list;
    at = at.parentElement
  ) {
    y += pixels(at.style.top) + pixels(at.dataset.above);
  }
  return {
    height: pixels(height),
    width: pixels(width),
    x: pixels(left),
    y,
  };
};

/** Where `written` counts from, which is below any notice at the top. */
const originOf = (list: HTMLElement, rem: number) => {
  const group = list.querySelector<HTMLElement>("[data-above]");
  return group
    ? {
        x: group.offsetLeft,
        y: group.offsetTop - Number(group.dataset.above) * rem,
      }
    : undefined;
};

/** The grid is always there. The list of a phone can be behind a pane. */
const isShown = (list: HTMLElement) =>
  list.dataset.grid !== undefined ||
  list.checkVisibility({ visibilityProperty: true });

/** Every item down to a screen below what shows. */
const itemsIn = (list: HTMLElement, { bottom, top }: View, rem: number) => {
  const items = new Map<string, Item>();
  const last = bottom + (bottom - top);
  const isWritten = list.dataset.grid !== undefined;
  for (const element of list.querySelectorAll<HTMLElement>("[data-item]")) {
    const place = isWritten
      ? written(element, list, rem)
      : measured(element, list);
    if (place.y > last) {
      break;
    }
    items.set(element.dataset.item ?? "", { element, place });
  }
  return items;
};

const placesIn = (items: ReadonlyMap<string, Item>) =>
  new Map(Array.from(items, ([id, { place }]) => [id, place]));

const isWriting = () =>
  document.activeElement instanceof HTMLTextAreaElement ||
  document.activeElement instanceof HTMLInputElement;

/** What Pingo makes of it, once everything is in place. */
const react = afterBurst((gesture: "glance" | "saved") => {
  pingo.play("header", gesture);
});
const reactTo = ({ leaves, moves }: Plan) => {
  if (moves.some(({ _tag }) => _tag === "Emerges")) {
    // The text is safe.
    react("saved", true);
  } else if (moves.some(({ _tag }) => _tag === "Lands")) {
    react("glance", true);
  } else if (leaves.length > 0) {
    react("glance");
  }
};

type Pictures = ReturnType<typeof makePictures>;

/** Starts one movement of an item that is at its new place already. */
const start = (
  move: Move,
  { element, place }: Item,
  was: Item | undefined,
  pictures: Pictures
) => {
  if (move._tag === "Emerges") {
    glide(element, { ...HOME, x: move.x, y: move.y });
  } else if (move._tag === "Lands") {
    glide(element, { ...HOME, opacity: 0, y: ABOVE });
  } else if (move._tag === "Goes") {
    const drawn = was ? lookOf(was.element) : HOME;
    // One that was just let go stays over the others until it is there.
    const front = Number(was?.element.style.zIndex) || undefined;
    glide(
      element,
      { ...drawn, x: drawn.x + move.x, y: drawn.y + move.y },
      move.leads ? { above: 2, curve: "in-out" } : { above: front }
    );
  } else {
    // Undone while it was still fading, it turns around.
    const left = pictures.take(move.id);
    glide(
      element,
      left
        ? {
            ...left.look,
            x: left.look.x + left.place.x - place.x,
            y: left.look.y + left.place.y - place.y,
          }
        : { ...HOME, opacity: 0, scale: SMALL }
    );
  }
};

/** Shows what happens between two states of a list. The second is on the page. */
const show = (
  plan: Plan,
  was: ReadonlyMap<string, Item>,
  items: ReadonlyMap<string, Item>,
  pictures: Pictures
) => {
  const moves = new Map(plan.moves.map((move) => [move.id, move]));
  for (const [id, item] of items) {
    const move = moves.get(id);
    const old = was.get(id);
    if (move) {
      start(move, item, old, pictures);
    } else if (
      old &&
      (old.place.x !== item.place.x || old.place.y !== item.place.y)
    ) {
      // What the page put elsewhere without a movement is there now.
      stop(item.element);
    }
  }
};

const nothing: Plan = { leaves: [], moves: [] };

/** Follows a list from one state to the next. */
const follow = (list: HTMLElement, moves: Moves) => {
  const pictures = makePictures(list);
  // Known before each change, because asking after one lays out the page.
  let height = list.clientHeight;
  let top = list.scrollTop;
  let rem = Number.parseFloat(
    getComputedStyle(document.documentElement).fontSize
  );
  const view = (): View => ({ bottom: top + height, top });
  let last: Scene | undefined = moves.scene;
  let items = itemsIn(list, view(), rem);
  let origin = originOf(list, rem) ?? { x: 0, y: 0 };
  return {
    measure: () => {
      height = list.clientHeight;
      rem = Number.parseFloat(
        getComputedStyle(document.documentElement).fontSize
      );
      items = itemsIn(list, view(), rem);
      origin = originOf(list, rem) ?? origin;
    },
    pictures,
    /** A notice above the items came or went, or the first item did. */
    shift: () => {
      origin = originOf(list, rem) ?? origin;
    },
    scroll: () => {
      top = list.scrollTop;
    },
    settle: () => {
      const [before, was] = [last, items];
      const { scene } = moves;
      last = scene;
      items = itemsIn(list, view(), rem);
      // Scrolling only brings others in.
      if (!(scene && before) || scene === before) {
        return;
      }
      const planned = isWriting()
        ? nothing
        : planMoves(
            { ...before, places: placesIn(was) },
            { ...scene, places: placesIn(items) },
            view()
          );
      const isEmpty = planned.leaves.length + planned.moves.length === 0;
      const plan = isEmpty || isShown(list) ? planned : nothing;
      show(plan, was, items, pictures);
      for (const leave of plan.leaves) {
        const gone = was.get(leave.id);
        if (gone) {
          pictures.add(leave, gone.element, gone.place, origin);
        }
      }
      reactTo(plan);
    },
  };
};

/**
 * Moves the items of a list, each with its `data-item`, from where they were to
 * where a change puts them. The page changes first and at once. What moves, and
 * what may not, is in `planMoves`. It goes on the first child of what scrolls,
 * which has to be positioned. On the grid, places are what the cards have as
 * their style, and `data-above` is how far down a group of them starts.
 */
export const MovesItems = Mount.make(
  "MovesItems",
  {
    args: {
      moves: Schema.instanceOf(Moves),
      /** From `moves.show`. */
      turn: Schema.Number,
    },
  },
  (mark: HTMLElement, { moves }, changes) =>
    Effect.gen(function* () {
      const list = mark.parentElement;
      if (!list) {
        return;
      }
      const { measure, pictures, scroll, settle, shift } = follow(list, moves);
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const changed = new MutationObserver((records) => {
            settle();
            if (records.some(({ target }) => target === list)) {
              shift();
            }
            // The pictures are no news.
            changed.takeRecords();
          });
          changed.observe(list, {
            attributeFilter: ["style"],
            childList: true,
            subtree: true,
          });
          // Another size of the list or of its letters is no movement.
          const resized = new ResizeObserver(measure);
          resized.observe(list);
          list.addEventListener("scroll", scroll, { passive: true });
          return () => {
            list.removeEventListener("scroll", scroll);
            changed.disconnect();
            resized.disconnect();
            pictures.keep(() => false);
          };
        }),
        (end) => Effect.sync(end)
      );
      // A picture may not outlive what this browser may show, even if nothing
      // else on the page changes with it.
      yield* Stream.runForEach(changes, () =>
        Effect.sync(() =>
          pictures.keep((id) => moves.scene?.knows(id) === true)
        )
      );
    }).pipe(Effect.as(Component.noop))
);
