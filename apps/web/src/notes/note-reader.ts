import { Schema } from "effect";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { AppRoute } from "#routes";
import { dayOf, text, timeOf } from "#text";
import { absence } from "./absence.ts";
import { CopyButton } from "./copy-button.ts";
import { CopyNotice } from "./copy-notice.ts";
import { destinationOf } from "./destination.ts";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { ReadingText } from "./reading-text.ts";
import { RefusedNote } from "./refused-note.ts";
import { WhoSees } from "./who-sees.ts";

/** One **Note** to read and copy. */
export const NoteReader = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "NoteReader",
  props: Schema.Struct({
    id: Schema.String,
    /** In a **Restricted Session**, which only reads and copies. */
    readOnly: Schema.Boolean,
  }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
  reads: { notice: CopyNotice },
})
  .make({
    init: () => null,
    update: ($) => $.model,
    view: (h) => {
      const { id, readOnly } = h.props;
      const book = bookOf(h.queries.book);
      const note = book?.notes.get(id);
      const { failed } = h.reads.notice;
      const byHand = failed?.id === id ? failed.attempt : 0;
      const moment =
        note && `${dayOf(note.editedAt)}, ${timeOf(note.editedAt)}`;
      const back = h.header
        .class("flex h-15 flex-none items-center gap-1 px-2.5 md:hidden")
        .children(
          h.a
            .attrs({
              "aria-label": text.backToNotes,
              href: AppRoute.Notes.href(),
            })
            .class(
              "press grid size-11.5 place-items-center rounded-xl text-text"
            )
            .children(Icon(h, "back")),
          h.span.class("text-sm text-soft").children(moment)
        );
      const closing = h.a
        .attrs({
          "aria-label": text.backToNotes,
          href: AppRoute.Notes.href(),
          title: text.backToNotes,
        })
        .class(
          "ml-1 grid size-10 flex-none place-items-center rounded-xl text-soft hover:bg-tint hover:text-fg max-md:hidden"
        )
        .children(Icon(h, "close"));
      if (!note) {
        return h.article
          .class("flex min-h-0 flex-1 flex-col")
          .children(
            back,
            h.div.class("flex justify-end p-3 max-md:hidden").children(closing),
            h.p
              .class("px-5.5 py-4 text-soft md:px-14 md:pt-0 md:pb-10")
              .children(absence(book, text.signedOut) ?? text.noteNotFound)
          );
      }
      const place = destinationOf(book?.collections ?? [], note.collection);
      return h.article.class("flex min-h-0 flex-1 flex-col").children(
        back,
        h.div
          .class(
            "flex flex-none items-center gap-2 max-md:order-last max-md:border-line max-md:border-t max-md:bg-tools max-md:px-3.5 max-md:pt-2.25 max-md:pb-[calc(0.625rem+env(safe-area-inset-bottom))] md:mt-2 md:h-13 md:pr-4 md:pl-14"
          )
          .children(
            h.div
              .class(
                "mr-auto min-w-0 text-[0.8125rem] text-soft leading-4.5 max-md:hidden"
              )
              .children(
                h.p.children(moment),
                place.id !== null &&
                  h.p
                    .class("flex flex-wrap gap-x-2")
                    .children(
                      place.name,
                      !readOnly &&
                        h.b
                          .class("font-semibold text-notice")
                          .children(WhoSees(h, { props: { id } }))
                    )
              ),
            !readOnly &&
              h.a
                .attrs({
                  href: AppRoute.EditNote.href({ params: { id } }),
                  title: text.edit,
                })
                .class(
                  "press flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-xl font-semibold text-soft hover:bg-tint hover:text-fg max-md:min-h-12.5 max-md:bg-control max-md:px-5 max-md:text-text"
                )
                .children(
                  Icon(h, "pen"),
                  h.span.class("md:sr-only").children(text.edit)
                ),
            CopyButton(h, { props: { id, look: "main" } }),
            closing
          ),
        byHand > 0 &&
          h.p
            .attr("role", "alert")
            .class("flex-none px-5.5 pt-3 text-notice md:px-14")
            .children(text.copyFailed),
        h.div
          .attrs({ "data-scroller": id, tabindex: "0" })
          .class(
            // Over the grid the border of the panel shows the focus: a frame around
            // the text would weigh more than the text.
            "-outline-offset-2 min-h-0 flex-1 overflow-y-auto px-5.5 pt-1.5 pb-6 [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] md:pt-3.5 md:pr-10 md:pb-15 md:pl-14 md:outline-none"
          )
          .children(
            note.title.trim() !== "" &&
              h.h1
                .class(
                  "wrap-anywhere mb-3 max-w-160 font-bold text-2xl text-fg leading-tight md:text-[1.625rem]"
                )
                .children(note.title),
            h.div
              .key(id)
              .class(
                "wrap-anywhere max-w-160 select-text whitespace-pre-wrap text-lg leading-7 md:text-[1.0625rem] md:leading-6.75"
              )
              .onMount(ReadingText({ body: note.body, selections: byHand }))
          ),
        note.state._tag === "Refused" &&
          RefusedNote(h, { props: { id, reason: note.state.reason } })
      );
    },
  })
  .pipe(Component.provide(LiveNotes.layer));
