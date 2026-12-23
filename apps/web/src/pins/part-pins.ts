import { Effect } from "effect";
import { Component, Mount } from "effect/ui";
import type { Look } from "#glide";
import { glide, HOME } from "#glide";
import { calm, curveOf } from "#motion";
import { apartFrom } from "./apart.ts";

const PART_MILLIS = 200;
/** What was let go stays there until the page has the new order. */
const PATIENCE_MILLIS = 90;

const X = "--sortable-drag-x";
const Y = "--sortable-drag-y";

const itemsOf = (list: Element) =>
  Array.from(list.children).filter(
    (item): item is HTMLElement =>
      item instanceof HTMLElement && item.dataset.sortableItem !== undefined
  );

const pixels = (item: HTMLElement, name: string) =>
  Number.parseFloat(item.style.getPropertyValue(name)) || 0;

/** How a parted item is drawn right now, in the middle of its way too. */
const partedBy = (item: HTMLElement): Look => {
  const { m41, m42 } = new DOMMatrix(getComputedStyle(item).transform);
  return { ...HOME, x: m41, y: m42 };
};

/** What `apartFrom` needs of the items of one row. */
const boxesOf = (items: readonly HTMLElement[]) =>
  items.map((item) => ({
    height: item.offsetHeight,
    width: item.offsetWidth,
    x: item.offsetLeft,
    y: item.offsetTop,
  }));

/** Makes room in one row, and says which of its items are not at home. */
const partRow = (
  row: Element,
  dragged: HTMLElement,
  /** The one beside its new place, in this row or in another. */
  beside: HTMLElement | null,
  parted: Set<HTMLElement>
) => {
  const items = itemsOf(row);
  const at = beside ? items.indexOf(beside) : -1;
  const isAfter = at >= 0 && beside?.dataset.dropPosition === "after";
  const shifts = apartFrom(
    boxesOf(items),
    items.indexOf(dragged),
    isAfter ? at + 1 : at
  );
  for (const [index, item] of items.entries()) {
    const { x = 0, y = 0 } = shifts[index] ?? {};
    if (item !== dragged && (parted.has(item) || x !== 0 || y !== 0)) {
      parted.add(item);
      item.style.transition = `transform ${PART_MILLIS}ms ${curveOf("out")}`;
      item.style.transform = `translate(${x}px, ${y}px)`;
    }
  }
};

const followDrag = (root: HTMLElement) => {
  /** Where the one under the finger was last seen. */
  let held: { readonly item: HTMLElement; readonly look: Look } | undefined;
  const parted = new Set<HTMLElement>();
  return {
    drag: (dragged: HTMLElement) => {
      // Letting go takes the offset away first, and the mark after that.
      if (dragged.style.getPropertyValue(X) !== "") {
        held = {
          item: dragged,
          look: { ...HOME, x: pixels(dragged, X), y: pixels(dragged, Y) },
        };
      }
      const beside = root.querySelector<HTMLElement>("[data-drop-position]");
      const rows = [dragged.parentElement, beside?.parentElement];
      for (const row of new Set(rows)) {
        if (row) {
          partRow(row, dragged, beside, parted);
        }
      }
    },
    letGo: () => {
      if (held) {
        glide(held.item, held.look, { above: 3, delay: PATIENCE_MILLIS });
        held = undefined;
      }
      for (const item of parted) {
        const look = partedBy(item);
        item.style.removeProperty("transform");
        item.style.removeProperty("transition");
        glide(item, look, { delay: PATIENCE_MILLIS });
      }
      parted.clear();
    },
  };
};

/**
 * While somebody drags a pin, the others make room for it. Where it goes is only
 * known to `sortPins`, which marks it. Once it is let go, everything stays where
 * it is seen for a moment, and `MovesItems` takes it from there.
 *
 * The keyboard moves pins at once, so nothing parts for it.
 */
export const PartsPins = Mount.make("PartsPins", {}, (root: HTMLElement) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const { drag, letGo } = followDrag(root);
      const changes = new MutationObserver(() => {
        const dragged = root.querySelector<HTMLElement>(
          "[data-sortable-item][data-dragging]"
        );
        if (!dragged) {
          letGo();
        } else if (!calm.matches) {
          drag(dragged);
        }
        // What this wrote is no news.
        changes.takeRecords();
      });
      changes.observe(root, {
        attributeFilter: ["data-dragging", "data-drop-position", "style"],
        subtree: true,
      });
      return () => changes.disconnect();
    }),
    (stop) => Effect.sync(stop)
  ).pipe(Effect.as(Component.noop))
);
