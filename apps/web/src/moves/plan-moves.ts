/*
 * What moves when a list of **Notes** changes, and what does not. These are
 * only the rules. `move-items.ts` measures the page and moves the elements.
 */

/** Where an item is within its list, in pixels, whatever is scrolled. */
export interface Place {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

/** What a list is meant to show. */
export interface Scene {
  /** The **Note** that this one is a copy of, made to lose no text. */
  readonly copyOf: (id: string) => string | null;
  /** Whether this browser still has it, in the list or not. */
  readonly knows: (id: string) => boolean;
  /** Every item, drawn or not. */
  readonly order: readonly string[];
  /** What the places depend on besides the **Notes**, such as the width. */
  readonly page: readonly unknown[];
  readonly pins: readonly string[];
}

/** A list as it is on the page. */
export interface Drawn extends Scene {
  /** Only what is in the document. */
  readonly places: ReadonlyMap<string, Place>;
}

/** The part of the list that shows now. */
export interface View {
  readonly bottom: number;
  readonly top: number;
}

/** Something drawn this far from its place, on its way there. */
interface From {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

export type Move =
  /** It was elsewhere. The ones that `leads` are what the person moved. */
  | ({ readonly _tag: "Goes"; readonly leads: boolean } & From)
  /** New here. */
  | { readonly _tag: "Lands"; readonly id: string }
  /** Back from the archive or **Trash**. */
  | { readonly _tag: "Returns"; readonly id: string }
  /** A copy, from behind the **Note** it is a copy of. */
  | ({ readonly _tag: "Emerges" } & From);

/** One whose element is gone, so only a picture of it can move. */
export interface Leave {
  readonly id: string;
  /** Its place is above or below what shows, or nowhere in the list. */
  readonly toward: -1 | 0 | 1;
}

export interface Plan {
  readonly leaves: readonly Leave[];
  readonly moves: readonly Move[];
}

/** More than this at once is a new set of **Notes**, not an arrival. */
const FEW = 3;

const nothing: Plan = { leaves: [], moves: [] };

const isSeen = ({ height, y }: Place, view: View) =>
  y + height > view.top && y < view.bottom;

const isSamePage = (before: Drawn, after: Drawn) =>
  before.page.length === after.page.length &&
  before.page.every((part, index) => part === after.page[index]);

/** How something that was not in the list comes to its place. */
const comes = (id: string, place: Place, before: Drawn, after: Drawn): Move => {
  if (before.knows(id)) {
    return { _tag: "Returns", id };
  }
  const original = after.places.get(after.copyOf(id) ?? "");
  return original
    ? {
        _tag: "Emerges",
        id,
        x: original.x - place.x,
        y: original.y - place.y,
      }
    : { _tag: "Lands", id };
};

/**
 * What to animate once the page already shows `after`. If this browser lost any
 * of what it showed, that is nothing at all: private text goes at once, and no
 * movement points at the place where it was.
 */
export const planMoves = (before: Drawn, after: Drawn, view: View): Plan => {
  if (before.order.length === 0 || !isSamePage(before, after)) {
    return nothing;
  }
  const shown = new Set(after.order);
  const gone = [...before.places.keys()].filter((id) => !after.places.has(id));
  if (gone.some((id) => !(shown.has(id) || after.knows(id)))) {
    return nothing;
  }
  const had = new Set(before.order);
  const added = [...after.places.keys()].filter((id) => !had.has(id));
  if (added.length > FEW) {
    return nothing;
  }
  const isMoved = (id: string) =>
    before.pins.includes(id) !== after.pins.includes(id);

  const moves: Move[] = [];
  for (const [id, place] of after.places) {
    const was = before.places.get(id);
    if (!had.has(id)) {
      if (isSeen(place, view)) {
        moves.push(comes(id, place, before, after));
      }
    } else if (
      was &&
      (was.x !== place.x || was.y !== place.y) &&
      (isSeen(was, view) || isSeen(place, view))
    ) {
      const [x, y] = [was.x - place.x, was.y - place.y];
      moves.push({ _tag: "Goes", id, leads: isMoved(id), x, y });
    }
  }

  const [first = ""] = after.places.keys();
  const leaves = gone.flatMap((id): Leave[] => {
    const was = before.places.get(id);
    if (!(was && isSeen(was, view)) || (shown.has(id) && !isMoved(id))) {
      return [];
    }
    if (!shown.has(id)) {
      return [{ id, toward: 0 }];
    }
    const isAbove = after.order.indexOf(id) < after.order.indexOf(first);
    return [{ id, toward: isAbove ? -1 : 1 }];
  });
  return { leaves, moves };
};
