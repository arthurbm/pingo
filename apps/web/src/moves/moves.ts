import type { FocusOn } from "#focus/focus";
import type { ShownNotes } from "#grid/shown-notes";
import { onScreen } from "#grid/shown-notes";
import type { NoteBook } from "#notes/note-sync";
import type { Scene } from "./plan-moves.ts";

/** What a list draws, before `Scene` works out what matters of it. */
interface Showing {
  readonly book: NoteBook | undefined;
  readonly focus: FocusOn;
  /** What else decides where things go: the room of the grid. */
  readonly room: unknown;
  readonly shown: ShownNotes;
}

/**
 * What a list shows now. Its view says so with `show`, and `MovesItems` reads it
 * once the page has changed, in the same step.
 */
export class Moves {
  #scene: Scene | undefined;
  #showing: Showing | undefined;
  #turn = 0;

  get scene(): Scene | undefined {
    return this.#scene;
  }

  /** Returns a number that grows whenever something is different. */
  show(next: Showing): number {
    const { book, focus, room, shown } = next;
    const now = this.#showing;
    const isSame =
      now?.shown === shown &&
      now.room === room &&
      now.focus === focus &&
      now.book?.notes === book?.notes &&
      now.book?.trash === book?.trash;
    if (!isSame) {
      this.#showing = next;
      this.#scene = {
        copyOf: (id) => book?.notes.get(id)?.copyOf ?? null,
        knows: (id) => book?.notes.has(id) || book?.trash.has(id) === true,
        order: onScreen(shown).map(({ id }) => id),
        page: [focus, room],
        pins: shown.pinned.map(({ id }) => id),
      };
      this.#turn += 1;
    }
    return this.#turn;
  }
}
