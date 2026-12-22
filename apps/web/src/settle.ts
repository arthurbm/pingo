import { Effect } from "effect";
import { Component, Mount } from "effect/ui";
import { glide, offsetOf } from "./glide.ts";

/** What comes in starts this much above its place, in pixels. */
const ABOVE = -8;
/** More than this at once is a new page of notes, not an arrival. */
const FEW = 3;

interface Place {
  readonly item: HTMLElement;
  readonly x: number;
  readonly y: number;
}

const itemsIn = (list: HTMLElement) =>
  list.querySelectorAll<HTMLElement>("[data-item]");

const namesIn = (list: HTMLElement) =>
  new Set(Array.from(itemsIn(list), ({ dataset }) => dataset.item ?? ""));

/** Where each item on screen is within the list, without its own movement. */
const measure = (list: HTMLElement) => {
  const places = new Map<string, Place>();
  const box = list.getBoundingClientRect();
  for (const item of itemsIn(list)) {
    const { bottom, left, top } = item.getBoundingClientRect();
    if (top > box.bottom) {
      break;
    }
    if (bottom >= box.top) {
      const { x, y } = offsetOf(item);
      places.set(item.dataset.item ?? "", {
        item,
        x: left - box.left - x,
        y: top - box.top - y + list.scrollTop,
      });
    }
  }
  return places;
};

const isWriting = () =>
  document.activeElement instanceof HTMLTextAreaElement ||
  document.activeElement instanceof HTMLInputElement;

/**
 * Lets the items of a list, each with its `data-item`, make room for one that
 * arrives. Only what is on screen moves, and nothing moves beside someone who
 * writes.
 */
export const Settles = Mount.make("Settles", {}, (list: HTMLElement) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      let places = measure(list);
      let known = namesIn(list);

      const settle = () => {
        const before = places;
        const seen = known;
        places = measure(list);
        known = namesIn(list);
        const added = [...places.keys()].filter((id) => !seen.has(id));
        const isNews = before.size > 0 && added.length <= FEW && !isWriting();
        if (!(isNews && list.checkVisibility({ visibilityProperty: true }))) {
          return;
        }
        for (const [id, { item, x, y }] of places) {
          const was = before.get(id);
          const drawn = offsetOf(item);
          if (was) {
            glide(item, {
              opacity: drawn.opacity,
              x: was.x + drawn.x - x,
              y: was.y + drawn.y - y,
            });
          } else if (!seen.has(id)) {
            glide(item, { opacity: 0, x: 0, y: ABOVE });
          }
        }
      };
      const changes = new MutationObserver(settle);
      changes.observe(list, { childList: true, subtree: true });
      // Another width or height is not a movement.
      const resized = new ResizeObserver(() => {
        places = measure(list);
      });
      resized.observe(list);
      return () => {
        changes.disconnect();
        resized.disconnect();
      };
    }),
    (stop) => Effect.sync(stop)
  ).pipe(Effect.as(Component.noop))
);
