import type { FocusOn } from "#focus/focus";
import { isInFocus } from "#focus/focus";
import { newestFirst } from "#notes/newest-first";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";

export interface ShownNotes {
  /** How many are not shown yet, because someone is looking. */
  readonly arrived: number;
  /** Below the pinned ones. */
  readonly notes: readonly LocalNote[];
  /** In the order set by hand. They follow it at once, whoever looks. */
  readonly pinned: readonly LocalNote[];
}

const nothing: ShownNotes = { arrived: 0, notes: [], pinned: [] };

type Held = readonly string[] | null;

/** The last answer for each set of notes: the grid asks at every step it scrolls. */
const answers = new WeakMap<
  NoteBook["notes"],
  {
    readonly focus: FocusOn;
    readonly held: Held;
    readonly pins: NoteBook["pins"];
    readonly shown: ShownNotes;
  }
>();

/**
 * What the grid shows: the pinned **Notes** in focus, and then every other one,
 * newest first, or those of `held` in that order. One that left is gone at once,
 * held or not.
 */
export const shownNotes = (
  book: NoteBook | undefined,
  held: Held,
  focus: FocusOn
): ShownNotes => {
  if (!book) {
    return nothing;
  }
  const { notes, pins } = book;
  const known = answers.get(notes);
  if (known?.held === held && known.focus === focus && known.pins === pins) {
    return known.shown;
  }
  const isPinned = new Set(pins);
  const shows = (note: LocalNote) =>
    !isPinned.has(note.id) && isInFocus(focus, note);
  const pinned = pins
    .flatMap((id) => notes.get(id) ?? [])
    .filter((note) => isInFocus(focus, note));
  let shown: ShownNotes;
  // With nothing on screen, nothing can move.
  if (held && held.length > 0) {
    const kept = new Set(held);
    let arrived = 0;
    for (const note of notes.values()) {
      const news = !(note.draft || kept.has(note.id)) && shows(note);
      arrived += news ? 1 : 0;
    }
    shown = {
      arrived,
      notes: held.flatMap((id) => notes.get(id) ?? []).filter(shows),
      pinned,
    };
  } else {
    shown = {
      arrived: 0,
      notes: newestFirst(notes.values()).filter(shows),
      pinned,
    };
  }
  answers.set(notes, { focus, held, pins, shown });
  return shown;
};

/**
 * Every **Note** in focus, newest first and pinned ones too, to hold that order.
 * One that loses its pin meanwhile is then at its place, and no news.
 */
export const orderToHold = (
  book: NoteBook | undefined,
  focus: FocusOn
): readonly string[] => {
  const { notes, pinned } = shownNotes(book, null, focus);
  const order = notes.map(({ id }) => id);
  // The others are in order already, and there can be thousands of them.
  for (const note of pinned) {
    const at = notes.findIndex(({ editedAt }) => editedAt <= note.editedAt);
    const next = notes[at]?.id;
    order.splice(
      next === undefined ? order.length : order.indexOf(next),
      0,
      note.id
    );
  }
  return order;
};

/** In the order of the screen and of the keyboard. */
export const onScreen = ({
  notes,
  pinned,
}: ShownNotes): readonly LocalNote[] => [...pinned, ...notes];
