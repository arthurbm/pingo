import { sameLabel } from "@pingo/domain";
import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { bookOf, LiveNotes } from "#notes/live-notes";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";

/**
 * What the grid and the list are limited to. `null` is everything. It is only a
 * view: it never reaches the server and changes no permission.
 */
export const FocusOn = Schema.NullOr(
  Schema.Union([
    Schema.Struct({
      /** `null` is the **Inbox**. */
      collection: Schema.NullOr(Schema.String),
    }),
    Schema.Struct({ label: Schema.String }),
  ])
);
export type FocusOn = typeof FocusOn.Type;

/** Whether a list shows a **Note**. Archived ones have a screen of their own. */
export const isInFocus = (
  focus: FocusOn,
  { archived, collection, labels }: LocalNote
): boolean => {
  if (archived || focus === null) {
    return !archived;
  }
  return "label" in focus
    ? labels.some((name) => sameLabel(name, focus.label))
    : focus.collection === collection;
};

const FocusMessage = UiSchema.TaggedEnum({
  Chose: { focus: FocusOn },
  /** What it is about was deleted, or this browser may not see it any more. */
  Vanished: {},
});

/** Whether there still is such a place. Without a full list, nobody knows. */
const isGone = (book: NoteBook | undefined, focus: FocusOn) => {
  if (!book?.complete || focus === null) {
    return false;
  }
  return "label" in focus
    ? !book.labels.some((name) => sameLabel(name, focus.label))
    : focus.collection !== null &&
        !book.collections.some(({ id }) => id === focus.collection);
};

/**
 * **Focus Mode**, for its bar and for what it limits. The app hosts it once, so
 * it stays while a **Note** opens and closes. It ends with the window.
 */
export const Focus = Component.define({
  message: FocusMessage,
  model: Schema.Struct({ focus: FocusOn }),
  name: "Focus",
  queries: {
    book: {
      args: () => ({}),
      onChange: () => FocusMessage.Vanished(),
      query: LiveNotes,
    },
  },
  shares: { receives: ["Chose"], value: ({ model }) => model.focus },
}).make({
  init: () => ({ focus: null }),
  update: {
    Chose: (_, { focus }) => ({ focus }),
    Vanished: ($) =>
      isGone(bookOf($.queries.book), $.model.focus) ? { focus: null } : $.model,
  },
});

export const focusing = FocusMessage;
