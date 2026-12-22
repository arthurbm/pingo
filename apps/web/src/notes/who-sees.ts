import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";
import { NoteHold } from "./hold-left.ts";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { visibilityOf, visibilityWords } from "./visibility.ts";

/**
 * Who sees a **Note** besides its owner, in words, or nothing. It follows the
 * time there is to undo, so where many are on screen only those just sent
 * somewhere need it.
 */
export const WhoSees = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "WhoSees",
  props: Schema.Struct({ id: Schema.String }),
  queries: {
    book: { args: () => ({}), query: LiveNotes },
    hold: { args: ({ props }) => ({ id: props.id }), query: NoteHold },
  },
})
  .make({
    init: () => null,
    update: ($) => $.model,
    view: (h) => {
      const book = bookOf(h.queries.book);
      const note = book?.notes.get(h.props.id);
      const hold = AsyncResult.getOrElse(h.queries.hold, () => null);
      return h.span.children(
        book && note && visibilityWords[visibilityOf(book, note, hold)]
      );
    },
  })
  .pipe(Component.provide([LiveNotes.layer, NoteHold.layer]));
