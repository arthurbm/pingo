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
  Schema.Struct({
    /** `null` is the **Inbox**. */
    collection: Schema.NullOr(Schema.String),
  })
);
export type FocusOn = typeof FocusOn.Type;

/** Whether a **Note** shows. */
export const isInFocus = (
  focus: FocusOn,
  { collection }: Pick<LocalNote, "collection">
): boolean => focus === null || focus.collection === collection;

const FocusMessage = UiSchema.TaggedEnum({
  Chose: { focus: FocusOn },
  /** Its **Collection** was deleted, or this browser may not see it any more. */
  Vanished: {},
});

/** Whether there still is such a place. Without a full list, nobody knows. */
const isGone = (book: NoteBook | undefined, focus: FocusOn) =>
  book?.complete === true &&
  focus !== null &&
  focus.collection !== null &&
  !book.collections.some(({ id }) => id === focus.collection);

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
