import type { FocusOn } from "#focus/focus";
import { isInFocus } from "#focus/focus";
import { newestFirst } from "#notes/newest-first";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";

export interface ShownNotes {
  /** How many are not shown yet, because someone is looking. */
  readonly arrived: number;
  readonly notes: readonly LocalNote[];
}

const nothing: ShownNotes = { arrived: 0, notes: [] };

type Held = readonly string[] | null;

/** The last answer for each set of notes: the grid asks at every step it scrolls. */
const answers = new WeakMap<
  NoteBook["notes"],
  {
    readonly focus: FocusOn;
    readonly held: Held;
    readonly shown: ShownNotes;
  }
>();

/**
 * What the grid shows: every **Note** in focus, newest first, or those of
 * `held` in that order. One that left is gone at once, held or not.
 */
export const shownNotes = (
  book: NoteBook | undefined,
  held: Held,
  focus: FocusOn
): ShownNotes => {
  if (!book) {
    return nothing;
  }
  const { notes } = book;
  const known = answers.get(notes);
  if (known?.held === held && known.focus === focus) {
    return known.shown;
  }
  let shown: ShownNotes;
  // With nothing on screen, nothing can move.
  if (held && held.length > 0) {
    const kept = new Set(held);
    let arrived = 0;
    for (const note of notes.values()) {
      const news = !(note.draft || kept.has(note.id)) && isInFocus(focus, note);
      arrived += news ? 1 : 0;
    }
    const there = held.flatMap((id) => notes.get(id) ?? []);
    shown = {
      arrived,
      notes: there.filter((note) => isInFocus(focus, note)),
    };
  } else {
    const all = newestFirst(notes.values());
    shown = {
      arrived: 0,
      notes: all.filter((note) => isInFocus(focus, note)),
    };
  }
  answers.set(notes, { focus, held, shown });
  return shown;
};
