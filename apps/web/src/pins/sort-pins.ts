import type { PinPlace } from "@pingo/domain";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { SortableGroupAnnouncement } from "effect/ui/kit";
import { SortableGroup } from "effect/ui/kit";
import { Icon } from "#icons";
import { text } from "#text";
import { PartsPins } from "./part-pins.ts";
import { inRows, placeAt, positionOf } from "./pin-order.ts";

/**
 * How a pinned one follows the finger, and where it would go: `data-dragging` is
 * on the one that moves, `data-drop-position` on the one beside its new place,
 * and both leave when it is let go. Nothing animates `translate`, or it would
 * lag behind. `PartsPins` moves the others.
 */
export const movingLook = {
  any: "data-moving:border-accent motion-safe:transition-[scale] duration-press ease-out motion-safe:data-dragging:scale-102 data-dragging:z-3 data-dragging:shadow-[0_14px_36px_var(--shadow)] data-dragging:[translate:var(--sortable-drag-x)_var(--sortable-drag-y)] data-drop-position:before:absolute data-drop-position:before:z-2 data-drop-position:before:bg-accent",
  horizontal:
    "data-drop-position:before:inset-y-0 data-drop-position:before:w-1 data-[drop-position=after]:before:right-0 data-[drop-position=before]:before:left-0",
  vertical:
    "data-drop-position:before:inset-x-0 data-drop-position:before:h-1 data-[drop-position=after]:before:bottom-0 data-[drop-position=before]:before:top-0",
};

/** What a screen reader hears of a move. */
const wordsOf = (
  said: SortableGroupAnnouncement | undefined,
  position: number,
  ids: readonly string[],
  nameOf: (id: string) => string
) => {
  switch (said?._tag) {
    case "Cancelled":
      return text.pinCancelled(nameOf(said.id));
    case "Dropped":
      return text.pinDropped(nameOf(said.id), position, ids.length);
    case "Moved":
      return text.pinMoved(position, ids.length);
    case "PickedUp":
      return text.pinPickedUp(nameOf(said.id), position, ids.length);
    default:
      return "";
  }
};

/** What `sortPins` gives to whoever draws the pinned ones. */
export interface PinParts<M> {
  /** The button that moves this one, by mouse, finger or keyboard. */
  readonly grip: (id: string, look: string) => View.Input<M>;
  /** Whether one is on its way, so that keys move it and nothing else. */
  readonly moving: boolean;
}

/**
 * The pinned **Notes** in rows of `across`, to put in order by hand: drag the
 * grip, or press it and use the arrow keys, or press the grip of another one.
 * With `across` at one they are a single column.
 */
export const sortPins = <M, R = never>(
  h: Html.H<M>,
  {
    across,
    disabled,
    ids,
    moved,
    nameOf,
  }: {
    readonly across: number;
    /** A work browser sees the order and cannot change it. */
    readonly disabled: boolean;
    readonly ids: readonly string[];
    readonly moved: (pin: {
      readonly id: string;
      readonly place: PinPlace;
    }) => M;
    readonly nameOf: (id: string) => string;
  },
  view: (sortable: SortableParts<M>, parts: PinParts<M>) => View.Input<M, R>
) => {
  const column = across === 1;
  return SortableGroup(h, {
    onEmit: ({ from, id, to }) =>
      moved({ id, place: placeAt(ids, id, positionOf(from, to, across)) }),
    props: {
      disabled,
      lists: column ? [{ id: "0", items: ids }] : inRows(ids, across),
      orientation: column ? "vertical" : "horizontal",
    },
    view: (sortable) => {
      const { announcement, moving } = sortable;
      const at = moving
        ? positionOf(moving.from, moving.to, across)
        : ids.indexOf(announcement?.id ?? "");
      return h.div.onMount(PartsPins()).children(
        view(sortable, {
          grip: (id, look) =>
            !disabled &&
            sortable
              .handle({ element: h.button, id })
              .attrs({
                "aria-label": text.movePin(nameOf(id)),
                title: text.movePinShort,
              })
              .class(look)
              .children(Icon(h, "grip")),
          moving: moving !== undefined,
        }),
        sortable
          .status(h.div.class("sr-only"))
          .children(wordsOf(announcement, at + 1, ids, nameOf))
      );
    },
  });
};

type SortableParts<M> = Parameters<
  Parameters<typeof SortableGroup<M, never>>[1]["view"]
>[0];
