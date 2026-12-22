import type { NoteText } from "@pingo/domain";
import type { Place, Shape } from "./arrange.ts";
import { arrange, FRAME_LINES } from "./arrange.ts";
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
interface Page {
  readonly cards: readonly Card[];
  readonly loose: boolean;
  readonly places: readonly Place[];
  readonly shapes: readonly Shape[];
  readonly start: number;
  readonly top: number;
}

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
    const same =
      before?.loose === loose &&
      before.shapes.length === shapes.length &&
      before.shapes.every((shape, index) => shape === shapes[index]);
    const top = this.#height;
    // The same cards at the same place are the same objects.
    if (!(same && before.top === top && before.start === start)) {
      const places = same
        ? before.places
        : arrange(shapes, room.columns, loose);
      const cards = places.map((place, index) => ({
        ...place,
        id: notes[index]?.id ?? "",
        index: start + index,
        title: shapes[index]?.at[place.span]?.title ?? 0,
        top: top + place.top,
      }));
      this.#pages.set(last, { cards, loose, places, shapes, start, top });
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
    this.#notes = notes;
    this.#starts = startsOf(notes);
    const ends = new Set(
      this.#starts.map(
        (_, at) => notes[(this.#starts[at + 1] ?? notes.length) - 1]?.id
      )
    );
    for (const id of this.#pages.keys()) {
      if (!ends.has(id)) {
        this.#pages.delete(id);
      }
    }
    this.#cards = [];
    this.#height = 0;
    this.#next = 0;
  }
}
