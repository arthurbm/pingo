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
  { readonly held: Held; readonly shown: ShownNotes }
>();

/**
 * What the grid shows: every **Note**, newest first, or those of `held` in that
 * order. One that left is gone at once, held or not.
 */
export const shownNotes = (
  book: NoteBook | undefined,
  held: Held
): ShownNotes => {
  if (!book) {
    return nothing;
  }
  const { notes } = book;
  const known = answers.get(notes);
  if (known?.held === held) {
    return known.shown;
  }
  let shown: ShownNotes;
  // With nothing on screen, nothing can move.
  if (held && held.length > 0) {
    const kept = new Set(held);
    let arrived = 0;
    for (const { draft, id } of notes.values()) {
      arrived += draft || kept.has(id) ? 0 : 1;
    }
    shown = { arrived, notes: held.flatMap((id) => notes.get(id) ?? []) };
  } else {
    shown = { arrived: 0, notes: newestFirst(notes.values()) };
  }
  answers.set(notes, { held, shown });
  return shown;
};
