import { newestFirst } from "#notes/newest-first";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { standsAlone } from "./word.ts";

const WHITESPACE = /\s+/gu;
const ACCENTS = /[\u0300-\u036F]/gu;
const STARTS_WITH_ACCENT = /^[\u0300-\u036F]/u;

/** On one line, for a row of results. Never used for copying. */
export const oneLine = (text: string) => text.replace(WHITESPACE, " ").trim();

/** Without case or accents. Punctuation stays: `C#` is not `C++`. */
export const fold = (text: string) =>
  text.normalize("NFD").replace(ACCENTS, "").toLowerCase();

/** A text on one line, as it is shown and as it is compared. */
export interface Line {
  readonly folded: string;
  readonly shown: string;
}

export const lineOf = (text: string): Line => {
  const shown = oneLine(text);
  return { folded: fold(shown), shown };
};

interface Readable {
  readonly body: Line;
  /** All that is compared. No query matches across two of them. */
  readonly folded: readonly string[];
  readonly labels: Line;
  readonly title: Line;
}

/**
 * Reading 5,000 notes is most of the work, so each is read once. The entry goes
 * away with its note, which leaves no text behind when access to it ends.
 */
const read = new WeakMap<LocalNote, Readable>();

/** A **Note** ready to compare and to show in a row. */
export const readable = (note: LocalNote): Readable => {
  const known = read.get(note);
  if (known) {
    return known;
  }
  const body = lineOf(note.body);
  const title = lineOf(note.title);
  const folded = [title.folded, body.folded, ...note.labels.map(fold)];
  const entry = { body, folded, labels: lineOf(note.labels.join(", ")), title };
  read.set(note, entry);
  return entry;
};

/** The last search of each version of the notes, which every render repeats. */
const searched = new WeakMap<
  NoteBook["notes"],
  { readonly found: readonly LocalNote[]; readonly query: string }
>();

/**
 * The **Notes** that contain what was typed, newest first. It only looks at the
 * notes it is given, and a browser only has the ones its **Session** may see.
 */
export const find = (
  notes: NoteBook["notes"],
  query: string
): readonly LocalNote[] => {
  const last = searched.get(notes);
  if (last?.query === query) {
    return last.found;
  }
  const wanted = fold(oneLine(query));
  const found = newestFirst(
    wanted === ""
      ? notes.values()
      : Array.from(notes.values()).filter((note) =>
          readable(note).folded.some((line) => line.includes(wanted))
        )
  );
  searched.set(notes, { found, query });
  return found;
};

/** A line split around what matched. */
export interface Passage {
  readonly after: string;
  readonly before: string;
  readonly match: string;
}

/** How much text to compare at once. */
const STRIDE = 1000;

/** Where the character is, in the text as written, that folds to this position. */
const unfold = (shown: string, at: number): number => {
  let position = 0;
  let passed = 0;
  // In long steps first: letter by letter takes a while in a long text.
  for (let to = STRIDE; to < shown.length; to += STRIDE) {
    const next = passed + fold(shown.slice(position, to)).length;
    if (next > at) {
      break;
    }
    position = to;
    passed = next;
  }
  for (const character of shown.slice(position)) {
    passed += fold(character).length;
    if (passed > at) {
      break;
    }
    position += character.length;
  }
  return position;
};

/** Where the query is in the text as written, with its accents. */
const locate = ({ folded, shown }: Line, query: string, whole: boolean) => {
  const wanted = fold(oneLine(query));
  let at = wanted === "" ? -1 : folded.indexOf(wanted);
  while (whole && at >= 0 && !standsAlone(folded, at, at + wanted.length)) {
    at = folded.indexOf(wanted, at + 1);
  }
  if (at < 0) {
    return;
  }
  let start = at;
  let end = at + wanted.length;
  if (fold(shown.slice(start, end)) !== wanted) {
    // Some character before it folds to more or fewer than one.
    start = unfold(shown, at);
    end = unfold(shown, at + wanted.length - 1) + 1;
  }
  while (STARTS_WITH_ACCENT.test(shown.slice(end, end + 1))) {
    end += 1;
  }
  return { end, start };
};

/** A match this far in would not show at the start of a row. */
const DEEP = 110;
/** What comes before a deep match, so that it is recognized. */
const LEAD = 60;
/** More than the lines a row shows. */
const SHOWN = 400;

/** The part of a line worth showing: around the match, or the start. */
export const passage = (
  line: Line,
  query: string,
  /** Only as a word of its own. */
  whole = false
): Passage & { readonly deep: boolean } => {
  const { shown: text } = line;
  const place = locate(line, query, whole);
  if (!place) {
    return {
      after: "",
      before: text.slice(0, SHOWN),
      deep: false,
      match: "",
    };
  }
  const { end, start } = place;
  const deep = start > DEEP;
  const space = text.indexOf(" ", start - LEAD);
  // From a whole word, unless what comes before has no spaces at all.
  const from = space >= 0 && space < start ? space + 1 : start - LEAD;
  return {
    after: text.slice(end, end + SHOWN),
    before: deep ? `… ${text.slice(from, start)}` : text.slice(0, start),
    deep,
    match: text.slice(start, end),
  };
};
