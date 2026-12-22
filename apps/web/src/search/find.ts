import { newestFirst } from "#notes/newest-first";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";

const WHITESPACE = /\s+/gu;
const ACCENTS = /[\u0300-\u036F]/gu;
const STARTS_WITH_ACCENT = /^[\u0300-\u036F]/u;

/** On one line, for a row of results. Never used for copying. */
export const oneLine = (text: string) => text.replace(WHITESPACE, " ").trim();

/** Without case or accents. Punctuation stays: `C#` is not `C++`. */
export const fold = (text: string) =>
  text.normalize("NFD").replace(ACCENTS, "").toLowerCase();

interface Readable {
  readonly body: string;
  /** Title, body and **Labels** as they are compared. No query holds a line break. */
  readonly folded: string;
  /** Its **Labels** in one line, as they are shown. */
  readonly labels: string;
  readonly title: string;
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
  const body = oneLine(note.body);
  const title = oneLine(note.title);
  const labels = note.labels.join(", ");
  const folded = [title, body, ...note.labels].map(fold).join("\n");
  const entry = { body, folded, labels, title };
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
          readable(note).folded.includes(wanted)
        )
  );
  searched.set(notes, { found, query });
  return found;
};

/** A text on one line, split around what matched. */
export interface Passage {
  readonly after: string;
  readonly before: string;
  readonly match: string;
}

/** Where the query is in the text as written, with its accents. */
const locate = (text: string, query: string) => {
  const wanted = fold(oneLine(query));
  const at = wanted === "" ? -1 : fold(text).indexOf(wanted);
  if (at < 0) {
    return;
  }
  let start = at;
  let end = at + wanted.length;
  if (fold(text.slice(start, end)) !== wanted) {
    // Some character before it folds to more or fewer than one.
    let folded = 0;
    let position = 0;
    start = -1;
    for (const character of text) {
      folded += fold(character).length;
      if (start < 0 && folded > at) {
        start = position;
      }
      position += character.length;
      if (folded >= at + wanted.length) {
        break;
      }
    }
    end = position;
  }
  while (STARTS_WITH_ACCENT.test(text.slice(end, end + 1))) {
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

/** The part of a one-line text worth showing: around the match, or the start. */
export const passage = (
  text: string,
  query: string
): Passage & { readonly deep: boolean } => {
  const place = locate(text, query);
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
