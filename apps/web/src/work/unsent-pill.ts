import { isBlank } from "@pingo/domain";
import { Schema } from "effect";
import { Command, Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { noticePill } from "#notice-pill";
import { AppRoute } from "#routes";
import { text } from "#text";

const Navigation = Router.navigable(AppRoute);

const UnsentPillMessage = UiSchema.TaggedEnum({
  Clicked: { id: Schema.String },
});

/**
 * Leads to text that needs the person and is not on screen: a new **Note** that
 * cannot be saved, which is in no list, or what became of a conflict.
 */
export const UnsentPill = Html.component({
  message: UnsentPillMessage,
  model: Schema.Null,
  name: "UnsentPill",
  props: Schema.Struct({
    /** The **Note** on screen, which speaks for itself. */
    noteId: Schema.NullOr(Schema.String),
  }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => null,
    update: {
      Clicked: ($, { id }) =>
        $.run(
          Navigation.EditNote.push({ params: { id } }).pipe(Command.asNoop)
        ),
    },
    view: (h) => {
      const others = Array.from(
        bookOf(h.queries.book)?.notes.values() ?? []
      ).filter(({ id }) => id !== h.props.noteId);
      const unsent = others.find((note) => note.draft && !isBlank(note));
      const next = unsent ?? others.find(({ preserved }) => preserved);
      return h.div.class("flex-none md:relative md:z-2 md:h-0").children(
        h.div.attr("role", "status").children(
          next &&
            noticePill(h, {
              clicked: UnsentPillMessage.Clicked({ id: next.id }),
              details: unsent ? text.openText : text.openNote,
              icon: unsent ? "pen" : "versions",
              key: next.id,
              title: unsent ? text.notSentText : text.preserved,
            })
        )
      );
    },
  })
  .pipe(Component.provide(LiveNotes.layer));
