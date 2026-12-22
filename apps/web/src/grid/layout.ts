import type { NoteText } from "@pingo/domain";
import type { Place, Shape } from "./arrange.ts";
import { FRAME_LINES, group, isSameShape, placesIn } from "./arrange.ts";
import type { Grouped } from "./regroup.ts";
import { regroup } from "./regroup.ts";
import type { WidthOf } from "./shape.ts";
import { previewOf, shapeOf } from "./shape.ts";

/*
 * Arranging thousands of cards takes most of a second, and a person sees a few
 * dozen. So the notes are cut in pages, each arranged on its own with no holes
 * where they meet, and only down to where someone looks. A cut depends on the
 * ID of a note, so one that arrives or leaves only changes the page it is in.
 */
const SHORTEST_PAGE = 24;
const LONGEST_PAGE = 72;

/** What the layout needs of a **Note**. The same object means the same text. */
export interface Written extends NoteText {
  readonly id: string;
}

/** The size of the grid and of its letters. A new object means a new size. */
export interface Room {
  /** The width of a column with its gap, in rem. */
  readonly column: number;
  readonly columns: number;
  readonly widthOf: WidthOf;
}

export interface Card extends Place {
  readonly id: string;
  /** In the order of the notes. */
  readonly index: number;
  /** Lines that its title takes. */
  readonly title: number;
}

export interface Arrangement {
  /** From the first note down to the line asked for, at least. */
  readonly cards: readonly Card[];
  /** Whether that is all of them. Until then `lines` is a guess. */
  readonly complete: boolean;
  /** The height of everything. */
  readonly lines: number;
}

/** Cards arranged together, and where they ended up. */
interface Page extends Grouped {
  readonly cards: readonly Card[];
  readonly loose: boolean;
  readonly places: readonly Place[];
  readonly start: number;
  readonly top: number;
}

/** How many pages are remembered as they were, for an undo. */
const REMEMBERED = 8;

const sameShapes = (a: readonly Shape[], b: readonly Shape[]) =>
  a.length === b.length &&
  a.every((shape, index) => isSameShape(shape, b[index]));

const cuts = (id: string) => {
  let hash = 0;
  for (const character of id.slice(-6)) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 65_521;
  }
  return hash % SHORTEST_PAGE === 0;
};

/** Where each page starts, counted from the oldest note, which never moves. */
const startsOf = (notes: readonly Written[]) => {
  const starts: number[] = [];
  let size = 0;
  for (let index = notes.length - 1; index >= 0; index -= 1) {
    size += 1;
    const { id = "" } = notes[index] ?? {};
    if (size === LONGEST_PAGE || (size >= SHORTEST_PAGE && cuts(id))) {
      starts.push(index);
      size = 0;
    }
  }
  if (size > 0) {
    // Too few to fill rows on their own.
    if (size < SHORTEST_PAGE) {
      starts.pop();
    }
    starts.push(0);
  }
  return starts.reverse();
};

/** Where the card of every **Note** goes. It remembers what it worked out. */
export class Layout {
  #cards: Card[] = [];
  #height = 0;
  #next = 0;
  #notes: readonly Written[] = [];
  /** As it was before the last change. */
  #old: {
    readonly notes: readonly Written[];
    readonly pages: ReadonlyMap<string, Page>;
  } = { notes: [], pages: new Map() };
  /** Pages that changed since, the last one first. */
  #past: readonly Pick<Page, "groups" | "loose" | "shapes">[] = [];
  /** By the ID of their last note. */
  readonly #pages = new Map<string, Page>();
  #room: Room | undefined;
  readonly #shapes = new Map<
    string,
    { note: Written | undefined; readonly shape: Shape }
  >();
  #starts: readonly number[] = [];

  /**
   * Arranges these notes, at least down to the line `until` and to the note at
   * `reach`. With `still`, a card that has a size keeps it, whatever happens to
   * its text.
   */
  arrange(
    notes: readonly Written[],
    room: Room,
    {
      reach = 0,
      still,
      until,
    }: {
      readonly reach?: number;
      readonly still: boolean;
      readonly until: number;
    }
  ): Arrangement {
    if (room !== this.#room) {
      this.#room = room;
      this.#pages.clear();
      this.#past = [];
      this.#shapes.clear();
      this.#notes = [];
    }
    if (notes !== this.#notes) {
      this.#follow(notes, still);
    }
    while (
      this.#height < until ||
      this.#cards.length <= reach ||
      this.#isKnown()
    ) {
      if (!this.more()) {
        break;
      }
    }
    const complete = this.#next === this.#starts.length;
    const count = this.#cards.length;
    return {
      cards: this.#cards,
      complete,
      lines: complete
        ? this.#height
        : Math.round((this.#height / Math.max(1, count)) * notes.length),
    };
  }

  /** Every card arranged so far. */
  get cards(): readonly Card[] {
    return this.#cards;
  }

  /** Arranges one more page. Says whether there was one. */
  more() {
    const start = this.#starts[this.#next];
    const room = this.#room;
    if (start === undefined || !room) {
      return false;
    }
    this.#next += 1;
    const notes = this.#notes.slice(start, this.#starts[this.#next]);
    const shapes = notes.map((note) => this.#shapeOf(note, room));
    const loose = this.#next === this.#starts.length;
    const { id: last = "" } = notes.at(-1) ?? {};
    const before = this.#pages.get(last);
    const same = before?.loose === loose && sameShapes(before.shapes, shapes);
    const top = this.#height;
    // The same cards at the same place are the same objects.
    if (!(same && before.top === top && before.start === start)) {
      const known = before && this.#joined(before, shapes.length, loose);
      const groups = same
        ? before.groups
        : (this.#past.find(
            (page) => page.loose === loose && sameShapes(page.shapes, shapes)
          )?.groups ??
          (known
            ? regroup(known, shapes, room.columns, loose)
            : group(shapes, room.columns, loose)));
      const places = same ? before.places : placesIn(groups);
      if (before && !same) {
        this.#remember(before);
      }
      const cards = places.map((place, index) => ({
        ...place,
        id: notes[index]?.id ?? "",
        index: start + index,
        title: shapes[index]?.at[place.span]?.title ?? 0,
        top: top + place.top,
      }));
      this.#pages.set(last, {
        cards,
        groups,
        loose,
        places,
        shapes,
        start,
        top,
      });
    }
    for (const card of this.#pages.get(last)?.cards ?? []) {
      this.#cards.push(card);
      this.#height = Math.max(
        this.#height,
        card.top + card.lines + FRAME_LINES
      );
    }
    return true;
  }

  #remember({ groups, loose, shapes }: Page) {
    this.#past = [{ groups, loose, shapes }, ...this.#past].slice(
      0,
      REMEMBERED
    );
  }

  /**
   * How the cards of a page were before. One that got too short is part of the
   * next one now.
   */
  #joined(page: Page, count: number, loose: boolean): Grouped | undefined {
    if (page.loose !== loose) {
      return;
    }
    const above = this.#old.pages.get(
      this.#old.notes[page.start - 1]?.id ?? ""
    );
    return above && count > page.shapes.length + 1
      ? {
          groups: [...above.groups, ...page.groups],
          shapes: [...above.shapes, ...page.shapes],
        }
      : page;
  }

  /** Whether a page that ended like the next one was arranged before. */
  #isKnown() {
    const end = this.#starts[this.#next + 1] ?? this.#notes.length;
    const last = this.#notes[end - 1];
    return (
      this.#next < this.#starts.length &&
      last !== undefined &&
      this.#pages.has(last.id)
    );
  }

  #shapeOf(note: Written, { column, columns, widthOf }: Room) {
    const known = this.#shapes.get(note.id);
    if (known) {
      return known.shape;
    }
    const shape = shapeOf(previewOf(note), column, columns, widthOf);
    this.#shapes.set(note.id, { note, shape });
    return shape;
  }

  #follow(notes: readonly Written[], still: boolean) {
    const present = new Set<string>();
    for (const note of notes) {
      present.add(note.id);
      const known = this.#shapes.get(note.id);
      if (known && known.note !== note) {
        if (still) {
          // The size stays for now. The old text does not.
          known.note = undefined;
        } else {
          this.#shapes.delete(note.id);
        }
      }
    }
    for (const id of this.#shapes.keys()) {
      if (!present.has(id)) {
        this.#shapes.delete(id);
      }
    }
    this.#old = { notes: this.#notes, pages: new Map(this.#pages) };
    this.#notes = notes;
    this.#starts = startsOf(notes);
    const ends = new Set(
      this.#starts.map(
        (_, at) => notes[(this.#starts[at + 1] ?? notes.length) - 1]?.id
      )
    );
    for (const [id, page] of this.#pages) {
      if (!ends.has(id)) {
        this.#remember(page);
        this.#pages.delete(id);
      }
    }
    this.#cards = [];
    this.#height = 0;
    this.#next = 0;
  }
}
