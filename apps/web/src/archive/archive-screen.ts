import { Schema } from "effect";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";
import { menuScreen } from "#menu-screen";
import { absence } from "#notes/absence";
import { destinationOf } from "#notes/destination";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { newestFirst } from "#notes/newest-first";
import type { LocalNote } from "#notes/note-record";
import { preview } from "#notes/preview";
import { AppRoute } from "#routes";
import { text, whenOf } from "#text";
import { BringBackButton } from "./bring-back-button.ts";

const row = <M>(h: Html.H<M>, note: LocalNote, place: string) => {
  const title = note.title.trim();
  const name = title || preview(note.body) || text.emptyNote;
  return h.li
    .key(note.id)
    .class(
      // As in the list of notes: an archive only grows.
      "[contain-intrinsic-block-size:auto_4.5rem] [content-visibility:auto]",
      "flex flex-wrap items-center gap-x-2.5 gap-y-2 border-line border-t py-3 first:border-t-0"
    )
    .children(
      h.a
        .attr("href", AppRoute.ReadNote.href({ params: { id: note.id } }))
        .class("-outline-offset-2 min-w-[min(10rem,100%)] flex-1 rounded-lg")
        .children(
          h.span
            .class("wrap-anywhere line-clamp-2 font-medium text-fg leading-5.5")
            .children(name),
          h.span
            .class("block truncate text-sm text-soft leading-5")
            .children(
              `${place}, ${whenOf(note.editedAt)}`,
              note.labels.length > 0 && ` · ${note.labels.join(", ")}`
            )
        ),
      BringBackButton(h, {
        key: note.id,
        props: {
          id: note.id,
          label: text.unarchiveOf(name.slice(0, 80)),
          look: "plain",
        },
      })
    );
};

/** The **Notes** that left the list, and the way back to it. */
export const ArchiveScreen = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "ArchiveScreen",
  /** Where its close button says it leads. */
  props: Schema.Struct({ close: Schema.String }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => null,
    update: ($) => $.model,
    view: (h) => {
      const book = bookOf(h.queries.book);
      const notes = newestFirst(book?.notes.values() ?? []).filter(
        ({ archived }) => archived
      );
      const missing = absence(book, text.signedOut);
      return menuScreen(
        h,
        { close: h.props.close, title: text.archive },
        missing !== undefined &&
          h.p
            .attr("role", "status")
            .class("text-pretty py-3 text-soft")
            .children(missing),
        missing === undefined &&
          notes.length === 0 &&
          h.div
            .class("py-3")
            .children(
              h.p.class("font-semibold text-fg").children(text.archiveEmpty),
              h.p.class("text-pretty text-soft").children(text.archiveEmptyHint)
            ),
        notes.length > 0 &&
          h.p
            .class(
              "text-pretty border-line border-b pb-3.5 text-soft leading-5.5"
            )
            .children(text.archiveHint),
        notes.length > 0 &&
          h.ul(
            notes.map((note) =>
              h.lazy(
                row,
                note,
                destinationOf(book?.collections ?? [], note.collection).name
              )
            )
          )
      );
    },
  })
  .pipe(Component.provide(LiveNotes.layer));
