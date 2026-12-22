import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { LiveArrivals } from "#browsers/live-arrivals";
import { noticePill } from "#notice-pill";
import { AppRoute } from "#routes";
import { text } from "#text";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { NoteSync } from "./note-sync.ts";

/*
 * How a person learns that their text became a **Note** of its own. The copy
 * says it, in its editor or open to read, until they answer. Anywhere else a
 * notice leads there.
 */

const Navigation = Router.navigable(AppRoute);

/** The person knows where their text is. */
export class Tell extends Command.Service<Tell>()("notes/Tell", {
  args: { id: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id }) =>
          Effect.sync(() => sync.tell(id))
    )
  );
}

const BothVersionsMessage = UiSchema.TaggedEnum({
  ClickedGotIt: {},
  ClickedOther: { id: Schema.String },
});

/** On the copy itself: what happened, and the way to the other version. */
export const BothVersions = Html.component({
  message: BothVersionsMessage,
  model: Schema.Null,
  name: "BothVersions",
  props: Schema.Struct({ id: Schema.String }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => null,
    update: {
      ClickedGotIt: ($) => $.run(Tell.make({ id: $.props.id })),
      ClickedOther: ($, { id }) =>
        $.run(
          Tell.make({ id: $.props.id }),
          Navigation.ReadNote.push({ params: { id } }).pipe(Command.asNoop)
        ),
    },
    view: (h) => {
      const book = bookOf(h.queries.book);
      const of = book?.notes.get(h.props.id)?.copyOf ?? null;
      const active = of !== null && book?.notes.has(of) === true;
      // Leaves the cursor in the text.
      const button = () =>
        h.button
          .attr("type", "button")
          .class("min-h-11 rounded-xl bg-control px-4 font-semibold text-fg")
          .on("pointerdown", () => undefined, { preventDefault: "always" });
      return h.div
        .attr("role", "status")
        .class("contents")
        .children(
          of !== null &&
            h.section
              .class(
                "grid flex-none gap-3 border-line border-t bg-panel px-5.5 py-4 text-[0.9375rem] leading-5.5 transition-opacity duration-swap ease-out starting:opacity-0 md:px-14"
              )
              .children(
                h.p
                  .class("max-w-160 text-pretty")
                  .children(
                    h.b
                      .class("block font-semibold text-fg")
                      .children(active ? text.bothKept : text.textKept),
                    active ? text.bothKeptHint : text.textKeptHint
                  ),
                h.div.class("flex flex-wrap gap-2").children(
                  active &&
                    button()
                      .on("click", BothVersionsMessage.ClickedOther({ id: of }))
                      .children(text.openOther),
                  button()
                    .on("click", BothVersionsMessage.ClickedGotIt())
                    .children(text.gotIt)
                )
              )
        );
    },
  })
  .pipe(Component.provide([LiveNotes.layer, Tell.layer]));

const CopyPillMessage = UiSchema.TaggedEnum({
  Clicked: { id: Schema.String },
});

/** Leads to a copy that is not on screen. The app hosts it once. */
export const CopyPill = Html.component({
  message: CopyPillMessage,
  model: Schema.Null,
  name: "CopyPill",
  props: Schema.Struct({
    /** The **Note** on screen, which speaks for itself. */
    noteId: Schema.NullOr(Schema.String),
  }),
  queries: {
    arrivals: { args: () => ({}), query: LiveArrivals },
    book: { args: () => ({}), query: LiveNotes },
  },
})
  .make({
    init: () => null,
    update: {
      Clicked: ($, { id }) =>
        $.run(
          Navigation.ReadNote.push({ params: { id } }).pipe(Command.asNoop)
        ),
    },
    view: (h) => {
      const book = bookOf(h.queries.book);
      const copies = Array.from(book?.notes.values() ?? []).filter(
        ({ copyOf }) => copyOf !== null
      );
      const next = copies.some(({ id }) => id === h.props.noteId)
        ? undefined
        : copies[0];
      // A new device is more urgent, and has the same place.
      const waits =
        AsyncResult.getOrElse(h.queries.arrivals, () => []).length > 0;
      const both =
        next?.copyOf !== undefined &&
        next.copyOf !== null &&
        book?.notes.has(next.copyOf);
      return h.div.class("flex-none md:relative md:h-0").children(
        h.div.attr("role", "status").children(
          next &&
            !waits &&
            noticePill(h, {
              clicked: CopyPillMessage.Clicked({ id: next.id }),
              details: both ? text.openCopy : text.openNote,
              icon: "versions",
              key: next.id,
              title: both ? text.bothKept : text.textKept,
            })
        )
      );
    },
  })
  .pipe(Component.provide([LiveArrivals.layer, LiveNotes.layer]));
