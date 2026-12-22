import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { find } from "./find.ts";

/** An empty search is not a second list of notes. */
const RECENT = 6;
/** Nobody reads further. Another word finds the rest. */
const MOST = 50;

const mostFor = (query: string) => (query.trim() === "" ? RECENT : MOST);

/** What matches a query that was just typed, or `null` before any note came. */
export const hitsIn = (
  book: NoteBook | undefined,
  query: string
): readonly string[] | null =>
  book
    ? find(book.notes, query)
        .slice(0, mostFor(query))
        .map(({ id }) => id)
    : null;

/** A search as the person left it. */
export interface Asked {
  /** What the arrows last reached. `null` is the first result. */
  readonly active: string | null;
  /** What matched when this query was typed. */
  readonly held: readonly string[] | null;
  readonly query: string;
}

/**
 * The results on screen. They keep the order they had when the query was typed,
 * so what arrives goes below and nothing moves under the highlight. A **Note**
 * that is no longer here is out at once.
 */
export const shownFrom = (
  book: NoteBook,
  { held, query }: Asked
): readonly LocalNote[] => {
  const before = held ?? [];
  const known = new Set(before);
  return [
    ...before.flatMap((id) => book.notes.get(id) ?? []),
    ...find(book.notes, query).filter(({ id }) => !known.has(id)),
  ].slice(0, Math.max(before.length, mostFor(query)));
};

/** The highlight, which may be on a **Note** that left. */
const expected = ({ active, held }: Asked) => active ?? held?.[0] ?? null;

/**
 * What Enter acts on. When the highlighted **Note** leaves, that is nothing. The
 * highlight would otherwise pass to a note nobody chose, and an Enter on its way
 * would copy that one.
 */
export const chosenFrom = (book: NoteBook, asked: Asked): string | null => {
  const id = expected(asked);
  return id !== null && shownFrom(book, asked).some((note) => note.id === id)
    ? id
    : null;
};

/** The result one step up or down, around the ends. */
export const stepFrom = (
  book: NoteBook,
  asked: Asked,
  step: -1 | 1
): string | null => {
  const shown = shownFrom(book, asked).map(({ id }) => id);
  const here = new Set(shown);
  const from = expected(asked);
  // One that left still has its place, so the step goes to its neighbor.
  const order = [
    ...(asked.held ?? []),
    ...shown.filter((id) => !asked.held?.includes(id)),
  ].filter((id) => here.has(id) || id === from);
  if (from === null) {
    return shown.at(step === 1 ? 0 : -1) ?? null;
  }
  const next = order.at((order.indexOf(from) + step) % order.length);
  return next !== undefined && here.has(next) ? next : null;
};
