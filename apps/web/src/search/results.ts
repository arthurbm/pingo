import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { find } from "./find.ts";
import { findNear } from "./near.ts";

/** An empty search is not a second list of notes. */
const RECENT = 6;
/** Nobody reads further. Another word finds the rest. */
const MOST = 50;
/** A misspelled word is better written again than looked for further down. */
export const MOST_NEAR = 10;

const mostFor = (query: string) => (query.trim() === "" ? RECENT : MOST);

/** The IDs of what was found, in order. */
export interface Hits {
  readonly exact: readonly string[];
  /** What has nearly those words. `null` while they are still being read. */
  readonly near: readonly string[] | null;
}

const idsOf = (notes: readonly LocalNote[]) => notes.map(({ id }) => id);

/** What matches a query that was just typed, or `null` before any note came. */
export const hitsIn = (
  book: NoteBook | undefined,
  query: string
): Hits | null => {
  if (!book) {
    return null;
  }
  const near = findNear(book.notes, query);
  return {
    exact: idsOf(find(book.notes, query).slice(0, mostFor(query))),
    near: near ? idsOf(near.slice(0, MOST_NEAR)) : null,
  };
};

/** A search as the person left it. */
export interface Asked {
  /** What the arrows last reached. `null` is the first result. */
  readonly active: string | null;
  /** What matched when this query was typed. */
  readonly held: Hits | null;
  readonly query: string;
}

/** What is on screen: the exact matches, and below them what nearly matches. */
export interface Shown {
  readonly exact: readonly LocalNote[];
  readonly near: readonly LocalNote[];
}

/**
 * The results on screen. They keep the order they had when the query was typed,
 * so what arrives goes below and nothing moves under the highlight. A **Note**
 * that is no longer here is out at once.
 */
export const shownFrom = (book: NoteBook, { held, query }: Asked): Shown => {
  const known = new Set([...(held?.exact ?? []), ...(held?.near ?? [])]);
  const list = (
    before: readonly string[],
    now: readonly LocalNote[],
    most: number
  ) =>
    [
      ...before.flatMap((id) => book.notes.get(id) ?? []),
      ...now.filter(({ id }) => !known.has(id)),
    ].slice(0, Math.max(before.length, most));
  return {
    exact: list(held?.exact ?? [], find(book.notes, query), mostFor(query)),
    near: list(held?.near ?? [], findNear(book.notes, query) ?? [], MOST_NEAR),
  };
};

/** The highlight, which may be on a **Note** that left. */
const expected = ({ active, held }: Asked) =>
  active ?? held?.exact[0] ?? held?.near?.[0] ?? null;

const shownIds = (book: NoteBook, asked: Asked) => {
  const { exact, near } = shownFrom(book, asked);
  return { exact: idsOf(exact), near: idsOf(near) };
};

/**
 * What Enter acts on. When the highlighted **Note** leaves, that is nothing. The
 * highlight would otherwise pass to a note nobody chose, and an Enter on its way
 * would copy that one.
 */
export const chosenFrom = (book: NoteBook, asked: Asked): string | null => {
  const id = expected(asked);
  const { exact, near } = shownIds(book, asked);
  return id !== null && (exact.includes(id) || near.includes(id)) ? id : null;
};

/** The result one step up or down, around the ends. */
export const stepFrom = (
  book: NoteBook,
  asked: Asked,
  step: -1 | 1
): string | null => {
  const shown = shownIds(book, asked);
  const here = new Set([...shown.exact, ...shown.near]);
  const from = expected(asked);
  // One that left still has its place, so the step goes to its neighbor.
  const order = (["exact", "near"] as const)
    .flatMap((group) => {
      const before = asked.held?.[group] ?? [];
      return [...before, ...shown[group].filter((id) => !before.includes(id))];
    })
    .filter((id) => here.has(id) || id === from);
  if (from === null) {
    return order.at(step === 1 ? 0 : -1) ?? null;
  }
  const next = order.at((order.indexOf(from) + step) % order.length);
  return next !== undefined && here.has(next) ? next : null;
};
