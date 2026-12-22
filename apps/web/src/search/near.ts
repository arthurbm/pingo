import { newestFirst } from "#notes/newest-first";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { find, fold, oneLine, readable } from "./find.ts";
import {
  isOneAway,
  isWord,
  isWritten,
  SHORTEST,
  tokensOf,
  trimmed,
} from "./word.ts";

type Notes = NoteBook["notes"];

/** The distinct words of each **Note**. They go away with it. */
const words = new WeakMap<LocalNote, readonly string[]>();
const wordsOf = (note: LocalNote) => {
  const known = words.get(note);
  if (known) {
    return known;
  }
  const found = new Set<string>();
  for (const line of readable(note).folded) {
    for (const token of tokensOf(line)) {
      if (isWord(token)) {
        found.add(token);
      }
    }
  }
  const list = [...found];
  words.set(note, list);
  return list;
};

/**
 * Every distinct word, with the **Notes** that have it, for each version of the
 * notes. It is made from nothing else, so a word is out of it as soon as the
 * last note with it left this browser.
 */
const lists = new WeakMap<Notes, ReadonlyMap<string, readonly LocalNote[]>>();

export const areWordsRead = (notes: Notes): boolean => lists.has(notes);

/**
 * Makes the list of words, one **Note** at a step, so that whoever runs it can
 * pause. It takes a few times longer than the literal search of all notes, and
 * nobody waits for it.
 */
export const readWords = function* (notes: Notes): Generator<void> {
  if (areWordsRead(notes)) {
    return;
  }
  const list = new Map<string, LocalNote[]>();
  for (const note of notes.values()) {
    for (const word of wordsOf(note)) {
      const others = list.get(word);
      if (others) {
        others.push(note);
      } else {
        list.set(word, [note]);
      }
    }
    yield;
  }
  lists.set(notes, list);
};

/** One part of a query. Only a word may be written with a mistake. */
interface Part {
  readonly text: string;
  readonly word: boolean;
}

const partsOf = (query: string): readonly Part[] =>
  fold(oneLine(query))
    .split(" ")
    .map(trimmed)
    .filter((chunk) => chunk !== "")
    .flatMap((chunk) => {
      const tokens = tokensOf(chunk);
      // One code in it makes a code of all of it, as in `ABC-123`.
      return tokens.every(isWritten)
        ? tokens.map((text) => ({ text, word: isWord(text) }))
        : [{ text: chunk, word: false }];
    });

const has = (note: LocalNote, part: string) =>
  readable(note).folded.some((line) => line.includes(part));

/**
 * The **Notes** that nearly have what was typed, newest first: each word as
 * written or one mistake away, and at least one of them only nearly. What
 * `find` has is not here. `undefined` until the words of these notes are read.
 */
export const findNear = (
  notes: Notes,
  query: string
): readonly LocalNote[] | undefined => {
  const list = lists.get(notes);
  if (!list) {
    return;
  }
  const parts = partsOf(query);
  const exact = new Set(find(notes, query));
  const near = parts.map(({ text, word }) => {
    const found = new Set<LocalNote>();
    // So few letters are near too much to say it beside what was asked for.
    if (word && (text.length > SHORTEST || exact.size === 0)) {
      for (const [other, having] of list) {
        if (isOneAway(other, text)) {
          for (const note of having) {
            found.add(note);
          }
        }
      }
    }
    return found;
  });
  const candidates = new Set(near.flatMap((found) => [...found]));
  return newestFirst(
    [...candidates].filter((note) => {
      if (exact.has(note)) {
        return false;
      }
      const written = parts.map(({ text }) => has(note, text));
      return (
        !written.every(Boolean) &&
        parts.every((_, index) => written[index] || near[index]?.has(note))
      );
    })
  );
};

/** The first word of a **Note** that made `findNear` offer it. */
export const nearWordIn = (
  note: LocalNote,
  query: string
): string | undefined => {
  for (const { text, word } of partsOf(query)) {
    const near =
      word && !has(note, text)
        ? wordsOf(note).find((other) => isOneAway(other, text))
        : undefined;
    if (near !== undefined) {
      return near;
    }
  }
};
